"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, ArchiveRestore, Copy, ExternalLink, GripVertical, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/lib/store";
import { POST_STATUSES, POST_STATUS_LABEL, WEEKDAY_LABEL } from "@/lib/labels";
import { PEOPLE } from "@/lib/people";
import { newId } from "@/lib/dates";
import { CONTENT_TYPES, POST_CHANNELS, POST_FORMATS, POST_GOALS, WEEKS_PER_CYCLE, emptyPost, parseTags, rollWeek, suggestions, weekdayOf } from "@/lib/content";
import type { Front, Post, PostStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { confirmAction } from "@/components/confirm";
import { Avatar } from "@/components/brand";
import { LinkedTasks } from "@/components/tasks";
import { ActionButton, EmptyState, Field, FrontTag, PageHeader, SecondaryButton, Segmented, inputClass } from "@/components/ui-bits";
import { LSelect, DateField, TimeField, SuggestInput } from "@/components/lumora-fields";

const ORDER = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] as const;
const FRONTS: Front[] = ["Software", "Studio", "Lumora"];
const ALL = "";

function StatusPill({ status }: { status: PostStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-pill px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap",
        status === "nao iniciado" && "font-medium text-fg-subtle ring-1 ring-line-strong ring-inset",
        status === "em producao" && "bg-lime/12 text-fg ring-2 ring-lime-deep ring-inset",
        status === "pronto" && "bg-lime text-navy",
        status === "publicado" && "bg-action text-on-action",
      )}
    >
      {POST_STATUS_LABEL[status]}
    </span>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center rounded-pill bg-surface-2 px-2.5 py-1 text-[13px] font-medium text-fg-muted">{children}</span>;
}

const shortDate = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");

/** Ordem dentro da semana: pela data de publicação quando as duas têm data; senão pelo dia da semana. */
function byDay(a: Post, b: Post) {
  if (a.publish_date && b.publish_date && a.publish_date !== b.publish_date) return a.publish_date.localeCompare(b.publish_date);
  if (!(a.publish_date && b.publish_date)) {
    const d = ORDER.indexOf(a.weekday) - ORDER.indexOf(b.weekday);
    if (d) return d;
  }
  return (a.publish_time ?? "").localeCompare(b.publish_time ?? "");
}

/** Posts antigos guardados no aparelho (modo local) podem vir sem os campos novos. */
const norm = (p: Post): Post => ({ ...emptyPost(p.id), ...p, tags: p.tags ?? [] });

/** Compara rascunho e post salvo campo a campo ("" e nulo contam igual). */
function changed(a: Post, b: Post) {
  const v = (x: unknown) => JSON.stringify(x === "" || x === undefined ? null : x);
  return (Object.keys(b) as (keyof Post)[]).some((k) => v(a[k]) !== v(b[k]));
}

type Filters = { front: "Todos" | Front; profile: string; type: string; format: string; channel: string; status: string; owner: string; tag: string; q: string };
const NO_FILTERS: Filters = { front: "Todos", profile: ALL, type: ALL, format: ALL, channel: ALL, status: ALL, owner: ALL, tag: ALL, q: "" };

export default function ConteudoPage() {
  const { db, me, update } = useData();
  const all = useMemo(() => db.posts.map(norm), [db.posts]);
  const live = useMemo(() => all.filter((p) => !p.banked), [all]);
  const bank = useMemo(() => all.filter((p) => p.banked).sort((a, b) => a.title.localeCompare(b.title, "pt-BR")), [all]);
  const cycles = useMemo(() => [...new Set(live.map((p) => p.cycle))].sort((a, b) => a - b), [live]);
  const [cyclePick, setCyclePick] = useState<number | null>(null);
  const cycle = cyclePick ?? cycles[cycles.length - 1] ?? 1;
  const nextCycle = Math.max(0, ...cycles) + 1;
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draftNew, setDraftNew] = useState<Post | null>(null);
  const [bankOpen, setBankOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<"bank" | number | null>(null);
  const [placing, setPlacing] = useState<{ post: Post; week: number } | null>(null);

  const posts = live.filter((p) => p.cycle === cycle);
  const dragged = dragId ? (all.find((p) => p.id === dragId) ?? null) : null;
  const clientName = (id: string | null) => (id ? (db.clients.find((c) => c.id === id)?.name ?? "Cliente") : null);
  const q = f.q.trim().toLowerCase();
  const shown = posts.filter(
    (p) =>
      (f.front === "Todos" || p.front === f.front) &&
      (f.profile === ALL || (f.profile === "lumora" ? !p.client_id : p.client_id === f.profile)) &&
      (f.type === ALL || p.content_type === f.type) &&
      (f.format === ALL || p.format === f.format) &&
      (f.channel === ALL || p.channel === f.channel) &&
      (f.status === ALL || p.status === f.status) &&
      (f.owner === ALL || (f.owner === "none" ? !p.owner : p.owner === f.owner)) &&
      (f.tag === ALL || p.tags.includes(f.tag)) &&
      (!q || [p.title, p.brief, p.caption, p.visual, p.content_type, p.format, p.tags.join(" ")].join(" ").toLowerCase().includes(q)),
  );
  const filtering = JSON.stringify(f) !== JSON.stringify(NO_FILTERS);
  const ready = posts.filter((p) => p.status === "pronto" || p.status === "publicado").length;
  const producing = posts.filter((p) => p.status === "em producao").length;
  const weeks = [...new Set([...Array.from({ length: WEEKS_PER_CYCLE }, (_, i) => i + 1), ...posts.map((p) => p.week)])].sort((a, b) => a - b);
  const ordered = [...posts].sort((a, b) => a.week - b.week || byDay(a, b));
  const current = draftNew ?? all.find((p) => p.id === openId) ?? null;

  const opts = (pick: (p: Post) => string) => [...new Set(posts.map(pick).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const usedTypes = opts((p) => p.content_type);
  const usedFormats = opts((p) => p.format);
  const usedChannels = opts((p) => p.channel);
  const usedTags = [...new Set(posts.flatMap((p) => p.tags))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const usedClients = [...new Set(posts.map((p) => p.client_id).filter((x): x is string => Boolean(x)))];

  const startNew = (over: Partial<Post> = {}) => {
    const week = Math.min(WEEKS_PER_CYCLE, Math.max(1, ...posts.map((p) => p.week)));
    setOpenId(null);
    setDraftNew(
      emptyPost(newId("post"), {
        cycle,
        week,
        front: f.front === "Todos" ? "Studio" : f.front,
        owner: me,
        client_id: f.profile !== ALL && f.profile !== "lumora" ? f.profile : null,
        ...over,
      }),
    );
  };

  /** Guarda no banco: sai do calendário e perde a data (ganha outra ao ser reaproveitado). */
  const toBank = (p: Post) => {
    if (p.banked) return;
    const before = { banked: false, publish_date: p.publish_date, publish_time: p.publish_time };
    update("posts", p.id, { banked: true, publish_date: null, publish_time: null });
    toast.success("Guardado no banco de conteúdos", { description: p.title, action: { label: "Desfazer", onClick: () => update("posts", p.id, before) } });
  };
  /*
   * Arrastar próprio (ponteiro), no lugar do arrastar do navegador: assim a rodinha do mouse
   * rola a página durante o arrasto, a página rola sozinha perto das bordas e aparece um alvo
   * fixo "Guardar no banco" no topo. Alvos de soltar têm data-drop ("bank" ou o número da semana).
   * Só no mouse; no toque ficam os botões Guardar no banco / Colocar no ciclo.
   */
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const pending = useRef<{ id: string; x: number; y: number } | null>(null);
  const liveDrag = useRef<{ id: string | null; over: "bank" | number | null }>({ id: null, over: null });
  const dropRef = useRef<(id: string, target: "bank" | number) => void>(() => {});
  dropRef.current = (id, target) => {
    const p = all.find((x) => x.id === id);
    if (!p) return;
    if (target === "bank") toBank(p);
    else if (p.banked || p.week !== target || p.cycle !== cycle) setPlacing({ post: p, week: target });
  };

  useEffect(() => {
    let raf = 0;
    let lastX = 0;
    let lastY = 0;
    const targetAt = (x: number, y: number): "bank" | number | null => {
      const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]");
      const v = el?.dataset.drop;
      return !v ? null : v === "bank" ? "bank" : Number(v);
    };
    const retarget = () => {
      const t = targetAt(lastX, lastY);
      if (t !== liveDrag.current.over) {
        liveDrag.current.over = t;
        setOver(t);
      }
    };
    const tick = () => {
      if (!liveDrag.current.id) return;
      const edge = 90;
      let dy = 0;
      if (lastY < edge) dy = -Math.ceil((edge - lastY) / 5);
      else if (lastY > window.innerHeight - edge) dy = Math.ceil((lastY - (window.innerHeight - edge)) / 5);
      if (dy) window.scrollBy(0, dy);
      raf = requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      const pd = pending.current;
      if (pd && !liveDrag.current.id) {
        if (Math.hypot(e.clientX - pd.x, e.clientY - pd.y) < 6) return;
        liveDrag.current.id = pd.id;
        setDragId(pd.id);
        window.getSelection()?.removeAllRanges();
        document.body.classList.add("lumora-dragging");
        raf = requestAnimationFrame(tick);
      }
      if (!liveDrag.current.id) return;
      lastX = e.clientX;
      lastY = e.clientY;
      setGhost({ x: e.clientX, y: e.clientY });
      retarget();
    };
    const end = (drop: boolean) => {
      const { id, over: target } = liveDrag.current;
      pending.current = null;
      liveDrag.current = { id: null, over: null };
      if (!id) return;
      cancelAnimationFrame(raf);
      setDragId(null);
      setOver(null);
      setGhost(null);
      document.body.classList.remove("lumora-dragging");
      // O clique que vem depois de soltar não deve abrir a ficha do post.
      const swallow = (ev: MouseEvent) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
      if (drop && target != null) dropRef.current(id, target);
    };
    const up = () => end(true);
    const cancel = () => end(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && liveDrag.current.id) end(false);
    };
    const scrolled = () => liveDrag.current.id && retarget();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", scrolled, true);
    return () => {
      cancelAnimationFrame(raf);
      document.body.classList.remove("lumora-dragging");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, []);

  const dragProps = (p: Post) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if ((e.target as Element).closest("[data-no-drag]")) return;
      pending.current = { id: p.id, x: e.clientX, y: e.clientY };
    },
  });
  const canBank = Boolean(dragged && !dragged.banked);

  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((x) => ({ ...x, [k]: v }));
  const sel = cn(inputClass, "field py-2.5 text-[15px]");

  return (
    <div>
      <PageHeader
        kicker="Calendário editorial"
        title="Conteúdo"
        description="Sequência de 3 posts de Software, 3 de Studio e 3 institucionais da Lumora (sem dias fixos definidos)."
        action={
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-drop="bank"
              onClick={() => setBankOpen((o) => !o)}
              aria-expanded={bankOpen}
              aria-controls="banco"
              className={cn(
                "flex min-h-[50px] items-center gap-3 rounded-card bg-raised py-2 pr-4 pl-3 text-left shadow-card ring-1 ring-line ring-inset transition-shadow",
                canBank && "ring-2 ring-lime-deep",
                canBank && over === "bank" && "bg-lime/12",
              )}
            >
              <span className="grid size-9 place-items-center rounded-full bg-surface-2 text-fg">
                <Archive className="size-4" aria-hidden />
              </span>
              <span>
                <span className="block text-[15px] leading-tight font-semibold text-fg">Banco de conteúdos</span>
                <span className="block text-[13px] text-fg-muted">
                  {canBank && over === "bank" ? "Solte para guardar" : `${bank.length} ${bank.length === 1 ? "guardado" : "guardados"}`}
                </span>
              </span>
            </button>
            <ActionButton onClick={() => startNew()} icon={<Plus className="size-4" aria-hidden />}>
              Novo post
            </ActionButton>
          </div>
        }
      />

      <div className="gutter max-w-[1100px]">
        {bankOpen && (
          <section
            id="banco"
            aria-labelledby="banco-t"
            data-drop="bank"
            className={cn("mb-6 rounded-panel bg-surface-2 p-5 ring-1 ring-line ring-inset md:p-6", canBank && over === "bank" && "ring-2 ring-lime-deep")}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="banco-t" className="text-[19px] font-semibold tracking-[-0.02em]">
                Banco de conteúdos
              </h2>
              <p className="text-[14px] text-fg-muted">Vale para todos os ciclos. Arraste um post para uma semana ou use Colocar no ciclo.</p>
            </div>
            {bank.length === 0 ? (
              <p className="mt-4 text-[15px] text-fg-muted">Nada guardado. Arraste um post de uma semana até o cartão Banco de conteúdos, ou use Guardar no banco na ficha do post.</p>
            ) : (
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {bank.map((p) => (
                  <li
                    key={p.id}
                    {...dragProps(p)}
                    className={cn("flex min-w-0 cursor-grab flex-col gap-2 rounded-card bg-raised p-3.5 shadow-card ring-1 ring-line ring-inset", dragId === p.id && "opacity-40")}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setDraftNew(null);
                        setOpenId(p.id);
                      }}
                      className="flex items-start gap-2 text-left"
                    >
                      <GripVertical className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden />
                      <span className="min-w-0 text-[15px] leading-snug font-semibold break-words text-fg">{p.title || "Sem título"}</span>
                    </button>
                    <span className="flex flex-wrap items-center gap-2 pl-6 text-[13px] text-fg-muted">
                      <FrontTag front={p.front} />
                      {p.content_type && <Chip>{p.content_type}</Chip>}
                      {p.format && <span>{p.format}</span>}
                    </span>
                    <button
                      type="button"
                      data-no-drag
                      onClick={() => setPlacing({ post: p, week: 1 })}
                      className="ml-6 inline-flex min-h-10 items-center gap-1.5 self-start rounded-pill px-3 text-[14px] font-semibold text-fg ring-1 ring-line-strong ring-inset hover:bg-surface-2"
                    >
                      <ArchiveRestore className="size-4" aria-hidden /> Colocar no ciclo {cycle}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="on-ink rounded-panel bg-ink p-6 text-on-ink md:p-8" aria-labelledby="ciclo">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="ciclo" className="text-[28px] font-semibold tracking-[-0.03em] text-on-ink">
                Ciclo {cycle}
              </h2>
              {cycles.length > 1 && (
                <LSelect
                  aria-label="Trocar de ciclo"
                  className="min-h-11 rounded-pill bg-white/10 px-3 text-[15px] text-on-ink ring-1 ring-white/15"
                  value={cycle}
                  onChange={(e) => setCyclePick(Number(e.target.value))}
                >
                  {cycles.map((c) => (
                    <option key={c} value={c} className="text-fg">
                      Ciclo {c}
                    </option>
                  ))}
                </LSelect>
              )}
            </div>
            <p className="text-[15px] text-fog">
              <span className="font-semibold text-lime-glow">{ready} prontos</span>, {producing} em produção, {posts.length} no total
            </p>
          </div>
          <div className="mt-6 flex flex-wrap gap-2" role="img" aria-label={`${ready} de ${posts.length} posts prontos`}>
            {ordered.map((p) => (
              <span
                key={p.id}
                title={`Semana ${p.week}, ${WEEKDAY_LABEL[p.weekday]}: ${POST_STATUS_LABEL[p.status]}`}
                className={cn(
                  "module size-8 md:size-9",
                  p.status === "pronto" || p.status === "publicado"
                    ? "bg-lime shadow-[0_0_14px_rgba(176,245,0,0.4)]"
                    : p.status === "em producao"
                      ? "bg-lime/25 ring-2 ring-lime-glow/70 ring-inset"
                      : "bg-white/[0.07] ring-1 ring-white/12 ring-inset",
                )}
              />
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-fog-dim">Cada módulo é um post, na ordem do ciclo.</p>
            <button
              type="button"
              onClick={() => startNew({ cycle: nextCycle, week: 1 })}
              className="min-h-11 rounded-pill px-4 text-[14px] font-semibold text-lime-glow ring-1 ring-white/15 hover:bg-white/10"
            >
              Começar o ciclo {nextCycle}
            </button>
          </div>
        </section>

        <section className="mt-8 grid gap-4" aria-label="Filtros">
          <Segmented label="Frente" value={f.front} onChange={(v) => set("front", v)} options={[["Todos", "Todas as frentes"], ...FRONTS.map((x) => [x, x] as const)]} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className="relative col-span-2 block">
              <span className="sr-only">Buscar</span>
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
              <input className={cn(inputClass, "py-2.5 pl-10 text-[15px]")} placeholder="Buscar no título, pauta ou legenda" value={f.q} onChange={(e) => set("q", e.target.value)} />
            </label>
            <LSelect aria-label="Perfil" className={sel} value={f.profile} onChange={(e) => set("profile", e.target.value)}>
              <option value={ALL}>Perfis</option>
              <option value="lumora">Perfis da Lumora</option>
              {usedClients.map((id) => (
                <option key={id} value={id}>
                  Cliente: {clientName(id)}
                </option>
              ))}
            </LSelect>
            <LSelect aria-label="Tipo de conteúdo" className={sel} value={f.type} onChange={(e) => set("type", e.target.value)}>
              <option value={ALL}>Tipos</option>
              {usedTypes.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </LSelect>
            <LSelect aria-label="Formato" className={sel} value={f.format} onChange={(e) => set("format", e.target.value)}>
              <option value={ALL}>Formatos</option>
              {usedFormats.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </LSelect>
            <LSelect aria-label="Canal" className={sel} value={f.channel} onChange={(e) => set("channel", e.target.value)}>
              <option value={ALL}>Canais</option>
              {usedChannels.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </LSelect>
            <LSelect aria-label="Situação" className={sel} value={f.status} onChange={(e) => set("status", e.target.value)}>
              <option value={ALL}>Situações</option>
              {POST_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </LSelect>
            <LSelect aria-label="Quem faz" className={sel} value={f.owner} onChange={(e) => set("owner", e.target.value)}>
              <option value={ALL}>Equipe</option>
              {PEOPLE.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.short}
                </option>
              ))}
              <option value="none">Sem dono</option>
            </LSelect>
            {usedTags.length > 0 && (
              <LSelect aria-label="Etiqueta" className={sel} value={f.tag} onChange={(e) => set("tag", e.target.value)}>
                <option value={ALL}>Etiquetas</option>
                {usedTags.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </LSelect>
            )}
          </div>
          {filtering && (
            <p className="flex flex-wrap items-center gap-3 text-[15px] text-fg-muted">
              {shown.length} de {posts.length} posts
              <button type="button" onClick={() => setF(NO_FILTERS)} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-fg underline underline-offset-4">
                <X className="size-4" aria-hidden /> Limpar filtros
              </button>
            </p>
          )}
        </section>

        <div className="grid gap-10 pt-8 pb-16">
          {shown.length === 0 && filtering && <EmptyState>Nenhum post com esses filtros.</EmptyState>}
          {weeks.map((w) => {
            const items = shown
              .filter((p) => p.week === w)
              .sort(byDay);
            if (items.length === 0 && filtering) return null;
            return (
              <section key={w} aria-labelledby={`w-${w}`} data-drop={w}>
                <div className="flex items-center justify-between gap-3">
                  <h2 id={`w-${w}`} className="kicker">
                    Semana {w}
                  </h2>
                  <button type="button" onClick={() => startNew({ week: w })} className="inline-flex min-h-11 items-center gap-1.5 px-2 text-[14px] font-semibold text-fg-muted hover:text-fg">
                    <Plus className="size-4" aria-hidden /> Post nesta semana
                  </button>
                </div>
                {items.length === 0 && (
                  <p className={cn("mt-2 rounded-card border border-dashed border-line-strong px-5 py-5 text-center text-[14px] text-fg-muted", over === w && "border-lime-deep bg-lime/12")}>
                    {over === w ? "Solte para colocar nesta semana" : "Nenhum post nesta semana. Arraste um do banco ou de outra semana."}
                  </p>
                )}
                {items.length > 0 && (
                <ul className={cn("mt-2 divide-y divide-line overflow-hidden rounded-card bg-raised shadow-card ring-1 ring-line ring-inset", over === w && "ring-2 ring-lime-deep")}>
                  {items.map((p) => (
                    <li key={p.id} {...dragProps(p)} className={cn("cursor-grab", dragId === p.id && "opacity-40")}>
                      <button
                        onClick={() => {
                          setDraftNew(null);
                          setOpenId(p.id);
                        }}
                        className="grid w-full grid-cols-[3rem_1fr] gap-4 px-5 py-4 text-left transition-colors hover:bg-surface md:grid-cols-[3.5rem_1fr_auto] md:items-center md:px-6"
                      >
                        <span className="pt-0.5 text-[15px] font-semibold text-accent-text">
                          {WEEKDAY_LABEL[p.weekday]}
                          {p.publish_date && <span className="block text-[13px] font-medium text-fg-subtle">{shortDate(p.publish_date)}</span>}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[17px] leading-snug font-medium text-fg">{p.title || "Sem título"}</span>
                          <span className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
                            <FrontTag front={p.front} />
                            {p.client_id && <Chip>Cliente: {clientName(p.client_id)}</Chip>}
                            {p.content_type && <Chip>{p.content_type}</Chip>}
                            {p.format && <span>{p.format}</span>}
                            {p.channel && <span className="text-fg-subtle">· {p.channel}</span>}
                            {p.publish_time && <span className="text-fg-subtle">· {p.publish_time}</span>}
                          </span>
                          {p.tags.length > 0 && <span className="mt-1.5 block text-[13px] text-fg-subtle">{p.tags.map((t) => `#${t}`).join("  ")}</span>}
                          {p.blocked_by && p.status !== "pronto" && p.status !== "publicado" && (
                            <span className="mt-2 block text-[13px] font-semibold text-warn">Bloqueado: {p.blocked_by}</span>
                          )}
                        </span>
                        <span className="col-start-2 flex items-center gap-2 md:col-start-auto">
                          <StatusPill status={p.status} />
                          {p.owner && <Avatar id={p.owner} className="size-7 text-[11px]" />}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {dragged && (
        <>
          {canBank && (
            <div
              data-drop="bank"
              className={cn(
                "fixed top-4 left-1/2 z-[80] flex -translate-x-1/2 items-center gap-3 rounded-pill bg-ink px-5 py-3 text-[15px] font-semibold text-on-ink shadow-[0_18px_50px_-12px_rgba(7,14,24,0.6)] ring-2 ring-white/15 transition-colors",
                over === "bank" && "bg-lime text-navy ring-lime-deep",
              )}
            >
              <Archive className="size-4" aria-hidden /> {over === "bank" ? "Solte para guardar no banco" : "Arraste até aqui para guardar no banco"}
            </div>
          )}
          {ghost && (
            <div className="pointer-events-none fixed top-0 left-0 z-[85] max-w-[300px] rounded-card bg-ink px-4 py-2.5 text-on-ink shadow-[0_18px_50px_-12px_rgba(7,14,24,0.6)] ring-1 ring-white/15" style={{ transform: `translate(${ghost.x + 14}px, ${ghost.y + 14}px)` }}>
              <p className="truncate text-[14px] font-semibold">{dragged.title || "Sem título"}</p>
              <p className="mt-0.5 text-[12px] text-fog">
                {over === "bank" && canBank ? "Guardar no banco" : typeof over === "number" ? `Colocar na semana ${over}` : "Role com a rodinha ou leve até a borda"}
              </p>
            </div>
          )}
        </>
      )}

      <PlaceDialog
        key={placing ? `place-${placing.post.id}-${placing.week}` : "place-none"}
        placing={placing}
        cycle={cycle}
        onClose={() => setPlacing(null)}
        onDone={(c) => {
          if (c !== cycle) setCyclePick(c);
          setPlacing(null);
        }}
      />

      <PostSheet
        key={current?.id ?? "sheet-none"}
        post={current}
        isNew={Boolean(draftNew)}
        all={all}
        onClose={() => {
          setOpenId(null);
          setDraftNew(null);
        }}
        onCreated={(row) => {
          if (row.cycle !== cycle) setCyclePick(row.cycle);
          setDraftNew(null);
          setOpenId(row.id);
        }}
        onDuplicate={(p) => {
          const { id: _old, ...rest } = p;
          void _old;
          startNew({ ...rest, banked: false, title: `${p.title} (cópia)`, status: "nao iniciado", link: null, publish_date: null });
        }}
        onBank={(p) => {
          toBank(p);
          setOpenId(null);
        }}
        onPlace={(p) => {
          setOpenId(null);
          setPlacing({ post: p, week: 1 });
        }}
      />
    </div>
  );
}

type TextKey = "title" | "format" | "brief" | "visual" | "channel" | "content_type" | "goal" | "caption" | "cta" | "hashtags" | "refs";

function PostSheet({
  post,
  isNew,
  all,
  onClose,
  onCreated,
  onDuplicate,
  onBank,
  onPlace,
}: {
  post: Post | null;
  isNew: boolean;
  all: Post[];
  onClose: () => void;
  onCreated: (row: Post) => void;
  onDuplicate: (p: Post) => void;
  onBank: (p: Post) => void;
  onPlace: (p: Post) => void;
}) {
  const { db, insert, update, remove } = useData();
  const [d, setD] = useState<Post | null>(post);
  const [tagsText, setTagsText] = useState((post?.tags ?? []).join(", "));
  const draft = d ? { ...d, tags: parseTags(tagsText) } : null;
  const dirty = Boolean(post && draft && (isNew || changed(draft, post)));

  const lists = useMemo(
    () => ({
      types: suggestions(all, (p) => p.content_type, CONTENT_TYPES),
      formats: suggestions(all, (p) => p.format, POST_FORMATS),
      channels: suggestions(all, (p) => p.channel, POST_CHANNELS),
      goals: suggestions(all, (p) => p.goal, POST_GOALS),
      tags: [...new Set(all.flatMap((p) => p.tags))],
    }),
    [all],
  );

  const put = <K extends keyof Post>(k: K, v: Post[K]) => setD((x) => (x ? { ...x, [k]: v } : x));
  const text = (k: TextKey) => ({
    value: d?.[k] ?? "",
    onChange: (e: { target: { value: string } }) => put(k, e.target.value),
  });

  const save = () => {
    if (!draft) return;
    if (!draft.title.trim()) {
      toast.error("Dê um título ao post.");
      return;
    }
    const rolled = rollWeek(draft.cycle, draft.week);
    if (rolled.cycle !== draft.cycle) toast(`A semana ${draft.week} passa do ciclo ${draft.cycle}: o post foi para o ciclo ${rolled.cycle}, semana ${rolled.week}.`);
    const row: Post = {
      ...draft,
      ...rolled,
      title: draft.title.trim(),
      link: draft.link?.trim() || null,
      blocked_by: draft.blocked_by?.trim() || null,
      publish_time: draft.publish_time || null,
      publish_date: draft.publish_date || null,
    };
    setD(row);
    if (isNew) {
      insert("posts", row);
      toast.success("Post criado");
      onCreated(row);
    } else {
      const { id, ...patch } = row;
      update("posts", id, patch);
      toast.success("Alterações salvas");
    }
  };

  const area = cn(inputClass, "resize-y");
  const legend = "mb-1 text-[19px] font-semibold tracking-[-0.02em]";

  return (
    <Sheet
      open={Boolean(post)}
      onOpenChange={(o) => {
        if (o) return;
        if (!dirty) return onClose();
        confirmAction(
          isNew
            ? { title: "Descartar este post novo?", description: "Ele ainda não foi criado. O que você preencheu se perde.", confirmLabel: "Descartar", cancelLabel: "Continuar editando", tone: "danger" }
            : { title: "Sair sem salvar?", description: "As alterações desta ficha ainda não foram salvas.", confirmLabel: "Sair sem salvar", cancelLabel: "Continuar editando", tone: "danger" },
        ).then((ok) => ok && onClose());
      }}
    >
      <SheetContent side="right" className="w-full data-[side=right]:w-full gap-0 overflow-x-hidden overflow-y-auto bg-surface sm:max-w-xl">
        {post && d && (
          <form
            className="contents"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <SheetHeader className="px-6 pt-8 pb-6">
              <p className="kicker">{isNew ? "Novo post" : post.banked ? "Banco de conteúdos" : `Ciclo ${post.cycle}, semana ${post.week}, ${WEEKDAY_LABEL[post.weekday]}`}</p>
              <SheetTitle className="mt-2 text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] text-fg">{isNew ? d.title || "Novo post" : post.title}</SheetTitle>
              <SheetDescription className="mt-2 flex flex-wrap items-center gap-2 text-[15px] text-fg-muted">
                <FrontTag front={d.front} /> {[d.content_type, d.format, d.channel].filter(Boolean).join(", ")}
              </SheetDescription>
            </SheetHeader>

            <div className="grid gap-8 border-t border-line px-6 py-7">
              <fieldset className="grid gap-4">
                <legend className={legend}>Andamento</legend>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Situação">
                    <LSelect className={cn(inputClass, "field")} value={d.status} onChange={(e) => put("status", e.target.value as PostStatus)}>
                      {POST_STATUSES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </LSelect>
                  </Field>
                  <Field label="Quem faz">
                    <LSelect className={cn(inputClass, "field")} value={d.owner ?? ""} onChange={(e) => put("owner", (e.target.value || null) as Post["owner"])}>
                      <option value="">Sem dono</option>
                      {PEOPLE.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.short}
                        </option>
                      ))}
                    </LSelect>
                  </Field>
                </div>
                <Field label="O que está travando (opcional)">
                  <input className={inputClass} value={d.blocked_by ?? ""} onChange={(e) => put("blocked_by", e.target.value)} placeholder="Ex.: falta a foto da equipe" />
                </Field>
              </fieldset>

              <fieldset className="grid gap-4">
                <legend className={legend}>De quem é</legend>
                <div>
                  <span className="mb-2 block text-[15px] text-fg-muted">Frente</span>
                  <Segmented label="Frente" value={d.front} onChange={(v) => put("front", v)} options={FRONTS.map((x) => [x, x === "Lumora" ? "Lumora (institucional)" : x] as const)} />
                </div>
                <Field label="Perfil onde sai">
                  <LSelect className={cn(inputClass, "field")} value={d.client_id ?? ""} onChange={(e) => put("client_id", e.target.value || null)}>
                    <option value="">Perfil da própria Lumora</option>
                    {db.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        Cliente: {c.name}
                      </option>
                    ))}
                  </LSelect>
                </Field>
              </fieldset>

              <fieldset className="grid gap-4">
                <legend className={legend}>O post</legend>
                <Field label="Título">
                  <input required autoFocus={isNew} className={inputClass} {...text("title")} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Tipo de conteúdo">
                    <SuggestInput options={lists.types} className={inputClass} placeholder="Escolha ou escreva" {...text("content_type")} />
                  </Field>
                  <Field label="Objetivo">
                    <SuggestInput options={lists.goals} className={inputClass} placeholder="Escolha ou escreva" {...text("goal")} />
                  </Field>
                  <Field label="Formato">
                    <SuggestInput options={lists.formats} className={inputClass} placeholder="Ex.: Carrossel" {...text("format")} />
                  </Field>
                  <Field label="Canal">
                    <SuggestInput options={lists.channels} className={inputClass} {...text("channel")} />
                  </Field>
                </div>
                <Field label="Etiquetas (separe por vírgula)">
                  <input className={inputClass} value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="Ex.: salões, lançamento, série dicas" />
                </Field>
                {lists.tags.length > 0 && (
                  <p className="-mt-2 flex flex-wrap gap-2">
                    {lists.tags
                      .filter((t) => !parseTags(tagsText).includes(t))
                      .slice(0, 12)
                      .map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTagsText((x) => parseTags(`${x}, ${t}`).join(", "))}
                          className="min-h-9 rounded-pill px-3 text-[13px] font-medium text-fg-muted ring-1 ring-line-strong ring-inset hover:bg-surface-2"
                        >
                          + {t}
                        </button>
                      ))}
                  </p>
                )}
              </fieldset>

              <fieldset className="grid gap-4">
                <legend className={legend}>Quando sai</legend>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Ciclo">
                    <input type="number" min={1} className={inputClass} value={d.cycle} onChange={(e) => put("cycle", Math.max(1, Number(e.target.value) || 1))} />
                  </Field>
                  <Field label={`Semana (1 a ${WEEKS_PER_CYCLE})`}>
                    <input type="number" min={1} className={inputClass} value={d.week} onChange={(e) => put("week", Math.max(1, Number(e.target.value) || 1))} />
                  </Field>
                  <Field label="Dia">
                    <LSelect className={cn(inputClass, "field")} value={d.weekday} onChange={(e) => put("weekday", e.target.value as Post["weekday"])}>
                      {ORDER.map((w) => (
                        <option key={w} value={w}>
                          {WEEKDAY_LABEL[w]}
                        </option>
                      ))}
                    </LSelect>
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Data de publicação">
                    <DateField
                      className={inputClass}
                      value={d.publish_date ?? ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        setD((x) => (x ? { ...x, publish_date: v || null, weekday: v ? weekdayOf(v) : x.weekday } : x));
                      }}
                    />
                  </Field>
                  <Field label="Horário">
                    <TimeField className={inputClass} value={d.publish_time ?? ""} onChange={(e) => put("publish_time", e.target.value || null)} />
                  </Field>
                </div>
              </fieldset>

              <fieldset className="grid gap-4">
                <legend className={legend}>Roteiro e texto</legend>
                <Field label="O que desenvolver">
                  <textarea rows={4} className={area} {...text("brief")} />
                </Field>
                <Field label="Direção visual">
                  <textarea rows={3} className={area} {...text("visual")} />
                </Field>
                <Field label="Legenda">
                  <textarea rows={5} className={area} {...text("caption")} />
                </Field>
                <Field label="Chamada para ação (CTA)">
                  <input className={inputClass} {...text("cta")} />
                </Field>
                <Field label="Hashtags">
                  <input className={inputClass} placeholder="#exemplo #outra" {...text("hashtags")} />
                </Field>
                <Field label="Referências (links, ideias, inspirações)">
                  <textarea rows={3} className={area} {...text("refs")} />
                </Field>
                <Field label="Link da peça (Drive, Canva ou post publicado)">
                  <input type="url" className={inputClass} value={d.link ?? ""} onChange={(e) => put("link", e.target.value)} placeholder="https://" />
                </Field>
                {post.link && !isNew && (
                  <a href={post.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-fg underline underline-offset-4">
                    Abrir a peça <ExternalLink className="size-4" aria-hidden />
                  </a>
                )}
              </fieldset>

              {!isNew && (
                <section className="grid gap-3" aria-labelledby="post-tasks">
                  <h3 id="post-tasks" className="text-[19px] font-semibold tracking-[-0.02em]">
                    Próximos passos
                  </h3>
                  <LinkedTasks refType="post" refId={post.id} defaultOwners={post.owner ? [post.owner] : []} area="conteudo" />
                </section>
              )}

              {!isNew && (
                <div className="flex flex-wrap gap-3 border-t border-line pt-6">
                  {post.banked ? (
                    <SecondaryButton type="button" onClick={() => onPlace(post)}>
                      <ArchiveRestore className="size-4" aria-hidden /> Colocar no ciclo
                    </SecondaryButton>
                  ) : (
                    <SecondaryButton type="button" onClick={() => onBank(post)}>
                      <Archive className="size-4" aria-hidden /> Guardar no banco
                    </SecondaryButton>
                  )}
                  <SecondaryButton type="button" onClick={() => onDuplicate(draft ?? post)}>
                    <Copy className="size-4" aria-hidden /> Duplicar
                  </SecondaryButton>
                  <SecondaryButton
                    type="button"
                    className="text-danger"
                    onClick={async () => {
                      if (!(await confirmAction({ title: "Excluir este post?", description: `"${post.title}" sai do calendário e não dá para desfazer. Se quiser usar depois, guarde no banco de conteúdos.`, tone: "danger" }))) return;
                      remove("posts", post.id);
                      toast.success("Post excluído");
                      onClose();
                    }}
                  >
                    <Trash2 className="size-4" aria-hidden /> Excluir
                  </SecondaryButton>
                </div>
              )}
            </div>

            <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 border-t border-line bg-surface/95 px-6 py-4 backdrop-blur">
              <span className="text-[14px] text-fg-muted">{dirty ? (isNew ? "Post ainda não criado" : "Alterações não salvas") : "Tudo salvo"}</span>
              <ActionButton type="submit" disabled={!dirty}>
                {isNew ? "Criar post" : "Salvar"}
              </ActionButton>
            </div>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** Pop-up ao soltar um post numa semana (ou ao usar "Colocar no ciclo"): acerta a semana e a data. */
function PlaceDialog({ placing, cycle, onClose, onDone }: { placing: { post: Post; week: number } | null; cycle: number; onClose: () => void; onDone: (cycle: number) => void }) {
  const { update } = useData();
  const [week, setWeek] = useState(placing?.week ?? 1);
  const [date, setDate] = useState(placing?.post.banked ? "" : (placing?.post.publish_date ?? ""));
  const [time, setTime] = useState(placing?.post.publish_time ?? "");
  const p = placing?.post;

  return (
    <Dialog open={Boolean(placing)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-panel bg-surface p-7 sm:max-w-md">
        {p && (
          <>
            <DialogHeader>
              <p className="kicker">{p.banked ? "Tirar do banco" : "Mudar de semana"}</p>
              <DialogTitle className="mt-2 text-[24px] leading-tight font-semibold tracking-[-0.03em] text-fg">{p.title || "Sem título"}</DialogTitle>
              <DialogDescription className="text-[15px] text-fg-muted">Confira a semana e defina a nova data de publicação.</DialogDescription>
            </DialogHeader>
            <form
              className="mt-2 grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                const rolled = rollWeek(cycle, week);
                update("posts", p.id, {
                  banked: false,
                  ...rolled,
                  publish_date: date || null,
                  publish_time: time || null,
                  ...(date ? { weekday: weekdayOf(date) } : {}),
                });
                toast.success(date ? `Post marcado para ${shortDate(date)}` : "Post colocado na semana, sem data");
                onDone(rolled.cycle);
              }}
            >
              <Field label={`Semana do ciclo ${cycle}`}>
                <LSelect className={cn(inputClass, "field")} value={week} onChange={(e) => setWeek(Number(e.target.value))}>
                  {Array.from({ length: WEEKS_PER_CYCLE }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      Semana {w}
                    </option>
                  ))}
                </LSelect>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Data de publicação">
                  <DateField autoFocus className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <Field label="Horário">
                  <TimeField className={inputClass} value={time} onChange={(e) => setTime(e.target.value)} />
                </Field>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
                <SecondaryButton type="button" onClick={onClose}>
                  Cancelar
                </SecondaryButton>
                <ActionButton type="submit">{date ? "Salvar data" : "Salvar sem data"}</ActionButton>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

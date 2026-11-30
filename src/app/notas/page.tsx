"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen, CalendarDays, FileText, Lock, PenLine, Pin, PinOff, Search, SquarePen, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/lib/store";
import { PERSON } from "@/lib/people";
import { longDate, newId } from "@/lib/dates";
import { extractLinks, linkableTargets, resolveLink, type LinkTarget } from "@/lib/links";
import type { PersonalNote } from "@/lib/types";
import { cn } from "@/lib/utils";
import { NoteBody } from "@/components/note-body";
import { isBriefingNote } from "@/lib/briefing";
import { RecordSheet, type RecordRef } from "@/components/record-sheet";
import { confirmAction } from "@/components/confirm";
import { Avatar } from "@/components/brand";
import { ActionButton, SecondaryButton, inputClass } from "@/components/ui-bits";
import { LSelect } from "@/components/lumora-fields";

const GROUPS: [LinkTarget["kind"], string][] = [
  ["client", "Clientes"],
  ["lead", "Leads"],
  ["project", "Projetos"],
  ["person", "Pessoas"],
  ["personal_note", "Anotações"],
  ["decision", "Decisões"],
  ["post", "Posts"],
];

const TEMPLATE_DIA = (data: string) => `# ${data}

## Foco do dia
- [ ]

## Conversas e contatos
-

## Próximos passos
- [ ] `;

type Folder = "todas" | "fixadas" | "minhas" | "equipe";
const FOLDERS: { id: Folder; label: string; icon: typeof FileText }[] = [
  { id: "todas", label: "Todas", icon: FileText },
  { id: "fixadas", label: "Fixadas", icon: Pin },
  { id: "minhas", label: "Só minhas", icon: Lock },
  { id: "equipe", label: "Da equipe", icon: Users },
];

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** Grupo da lista, como no Notes: Hoje, Ontem, 7 dias, 30 dias, depois por mês. */
function groupOf(iso: string, now = new Date()) {
  const d = new Date(iso);
  const days = Math.round((dayStart(now) - dayStart(d)) / 86400000);
  if (days <= 0) return "Hoje";
  if (days === 1) return "Ontem";
  if (days < 7) return "Últimos 7 dias";
  if (days < 30) return "Últimos 30 dias";
  return d.getFullYear() === now.getFullYear() ? MONTHS[d.getMonth()] : `${MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
}

/** Data curta da linha: hora se for hoje, "Ontem", ou dd/mm. */
function rowDate(iso: string, now = new Date()) {
  const d = new Date(iso);
  const days = Math.round((dayStart(now) - dayStart(d)) / 86400000);
  if (days <= 0) return hhmm(d);
  if (days === 1) return "Ontem";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}${d.getFullYear() === now.getFullYear() ? "" : `/${String(d.getFullYear()).slice(2)}`}`;
}

const fullDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}, ${hhmm(d)}`;
};

const previewOf = (body: string) =>
  body
    .replace(/- \[[ xX]\]/g, " ")
    .replace(/^\s*#+\s*/gm, "")
    .replace(/^\s*-\s+/gm, "")
    .replace(/\[\[|\]\]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export default function NotasPage() {
  return (
    <Suspense>
      <Notas />
    </Suspense>
  );
}

function Notas() {
  const { db, me, insert, update, remove } = useData();
  const router = useRouter();
  const params = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(params.get("id"));
  const [folder, setFolder] = useState<Folder>("todas");
  const [query, setQuery] = useState("");
  const [record, setRecord] = useState<RecordRef | null>(null);
  const targets = useMemo(() => linkableTargets(db), [db]);

  useEffect(() => {
    const id = params.get("id");
    if (id) setSelectedId(id);
  }, [params]);

  // Briefings do Claude ficam na aba própria, fora da lista de anotações.
  const notes = db.personal_notes.filter((n) => !isBriefingNote(n.id) || n.id === selectedId);
  const q = query.trim().toLowerCase();
  const match = (n: PersonalNote) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
  const visible = notes.filter((n) => n.owner === me || n.shared);
  const inFolder = (n: PersonalNote, f: Folder) =>
    f === "todas" ? true : f === "fixadas" ? n.owner === me && n.pinned : f === "minhas" ? n.owner === me && !n.shared : n.shared;
  const counts = Object.fromEntries(FOLDERS.map((f) => [f.id, visible.filter((n) => inFolder(n, f.id)).length])) as Record<Folder, number>;
  const list = visible.filter((n) => inFolder(n, folder) && match(n)).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const pinnedTop = folder === "todas" || folder === "minhas" ? list.filter((n) => n.owner === me && n.pinned) : [];
  const rest = list.filter((n) => !pinnedTop.includes(n));
  const groups: [string, PersonalNote[]][] = [];
  for (const n of rest) {
    const g = groupOf(n.updated_at);
    const last = groups[groups.length - 1];
    if (last && last[0] === g) last[1].push(n);
    else groups.push([g, [n]]);
  }
  const selected = notes.find((n) => n.id === selectedId) ?? null;

  function select(id: string | null) {
    setSelectedId(id);
    router.replace(id ? `/notas?id=${id}` : "/notas", { scroll: false });
  }

  function create(title: string, body = "") {
    if (!me) return;
    const now = new Date().toISOString();
    const id = newId("nota");
    insert("personal_notes", { id, owner: me, title, body, shared: false, pinned: false, created_at: now, updated_at: now });
    if (folder === "equipe" || folder === "fixadas") setFolder("todas");
    select(id);
  }

  function daily() {
    const title = `Diário, ${longDate()}`;
    const existing = notes.find((n) => n.owner === me && n.title === title);
    if (existing) select(existing.id);
    else create(title, TEMPLATE_DIA(longDate()));
  }

  function openTarget(t: LinkTarget) {
    if (t.kind === "lead" || t.kind === "client" || t.kind === "project") setRecord({ type: t.kind, id: t.id });
    else if (t.kind === "personal_note") select(t.id);
    else if (t.kind === "post") router.push("/conteudo");
    else if (t.kind === "decision") router.push("/decisoes");
    else router.push("/mapa");
  }

  return (
    <div className="gutter pt-6 md:pt-10">
      <header className={cn("flex flex-wrap items-end justify-between gap-4", selected && "max-lg:hidden")}>
        <div>
          <p className="kicker">Pessoal</p>
          <h1 className="mt-3 text-[clamp(30px,3vw,40px)] leading-[1.05] font-semibold tracking-[-0.035em]">Anotações</h1>
          <p className="mt-2 text-[15px] text-fg-muted">Suas notas ficam só com você. Compartilhe as que a equipe precisa ver.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SecondaryButton type="button" onClick={daily}>
            <CalendarDays className="size-4" aria-hidden /> Nota do dia
          </SecondaryButton>
          <ActionButton type="button" onClick={() => create("")} icon={<SquarePen className="size-4" aria-hidden />}>
            Nova nota
          </ActionButton>
        </div>
      </header>

      <div className="mt-6 overflow-hidden rounded-panel bg-raised shadow-card ring-1 ring-line ring-inset lg:grid lg:h-[calc(100dvh-220px)] lg:min-h-[520px] lg:grid-cols-[208px_320px_minmax(0,1fr)]">
        {/* Pastas */}
        <nav aria-label="Pastas" className={cn("border-line bg-surface-2/60 p-3 lg:border-r", selected && "max-lg:hidden")}>
          <p className="hidden px-3 pt-2 pb-2 text-[12px] font-semibold tracking-[0.06em] text-fg-subtle uppercase lg:block">Pastas</p>
          <ul className="no-scrollbar flex gap-1 overflow-x-auto lg:grid lg:overflow-visible">
            {FOLDERS.map((f) => {
              const on = folder === f.id;
              const Icon = f.icon;
              return (
                <li key={f.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setFolder(f.id)}
                    aria-current={on || undefined}
                    className={cn(
                      "flex min-h-10 w-full items-center gap-2.5 rounded-field px-3 text-left text-[15px] font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg",
                      on && "bg-lime/12 text-fg ring-2 ring-lime-deep ring-inset hover:bg-lime/12",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span className="flex-1 whitespace-nowrap">{f.label}</span>
                    <span className="text-[13px] text-fg-subtle tabular-nums">{counts[f.id]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Lista */}
        <section aria-label="Notas" className={cn("flex min-h-0 flex-col border-line lg:border-r", selected && "max-lg:hidden")}>
          <div className="border-b border-line p-3">
            <label className="relative block">
              <span className="sr-only">Buscar nas notas</span>
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" className={cn(inputClass, "rounded-pill py-2 pl-10 text-[15px]")} />
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {list.length === 0 && (
              <p className="px-3 py-8 text-center text-[15px] text-fg-muted">{q ? "Nada encontrado com essa busca." : folder === "todas" ? "Nenhuma anotação ainda. Comece pela nota do dia." : "Nenhuma nota nesta pasta."}</p>
            )}
            {pinnedTop.length > 0 && <NoteGroup title="Fixadas" notes={pinnedTop} selectedId={selectedId} me={me} onSelect={select} />}
            {groups.map(([g, ns]) => (
              <NoteGroup key={g} title={g} notes={ns} selectedId={selectedId} me={me} onSelect={select} />
            ))}
          </div>
          <p className="border-t border-line px-4 py-2.5 text-center text-[13px] text-fg-subtle">
            {list.length} {list.length === 1 ? "nota" : "notas"}
          </p>
        </section>

        {/* Nota aberta */}
        <section aria-label="Nota" className={cn("min-h-0 min-w-0", !selected && "max-lg:hidden")}>
          {selected ? (
            <Editor
              key={selected.id}
              note={selected}
              canEdit={selected.owner === me}
              targets={targets}
              onBack={() => select(null)}
              onOpen={openTarget}
              onSave={(patch) => update("personal_notes", selected.id, { ...patch, updated_at: new Date().toISOString() })}
              onDelete={async () => {
                if (!(await confirmAction({ title: "Excluir esta nota?", description: `"${selected.title || "Sem título"}" será apagada e não dá para desfazer.`, confirmLabel: "Excluir nota", tone: "danger" }))) return;
                remove("personal_notes", selected.id);
                select(null);
                toast("Nota excluída");
              }}
              backlinks={notes.filter((n) => n.id !== selected.id && selected.title.trim() && extractLinks(n.body).some((l) => resolveLink(l, targets)?.id === selected.id))}
              onSelect={select}
            />
          ) : (
            <div className="grid h-full place-items-center p-10">
              <div className="max-w-xs text-center">
                <FileText className="mx-auto size-8 text-fg-subtle" aria-hidden />
                <p className="mt-3 text-[15px] text-fg-muted">Escolha uma nota na lista ou crie uma nova. Use [[nome]] para ligar a nota a um cliente, lead ou projeto.</p>
              </div>
            </div>
          )}
        </section>
      </div>
      <RecordSheet record={record} onClose={() => setRecord(null)} />
    </div>
  );
}

function NoteGroup({ title, notes, selectedId, me, onSelect }: { title: string; notes: PersonalNote[]; selectedId: string | null; me: string | null; onSelect: (id: string) => void }) {
  return (
    <div className="pt-3">
      <h2 className="px-3 pb-1.5 text-[13px] font-semibold text-fg-subtle first-letter:uppercase">{title}</h2>
      <ul>
        {notes.map((n, i) => {
          const on = n.id === selectedId;
          const preview = previewOf(n.body);
          const other = n.owner !== me;
          return (
            <li key={n.id} className={cn(i > 0 && !on && notes[i - 1]?.id !== selectedId && "border-t border-line/70")}>
              <button
                type="button"
                onClick={() => onSelect(n.id)}
                aria-current={on || undefined}
                className={cn("block w-full rounded-field px-3 py-2.5 text-left transition-colors hover:bg-surface-2", on && "bg-lime/12 ring-2 ring-lime-deep ring-inset hover:bg-lime/12")}
              >
                <span className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-fg">{n.title || "Sem título"}</span>
                  {n.shared && !other && <Users className="size-3.5 shrink-0 text-fg-subtle" aria-label="Compartilhada" />}
                </span>
                <span className="mt-0.5 flex min-w-0 items-center gap-2 text-[13px]">
                  <span className="shrink-0 font-medium text-fg-muted tabular-nums">{rowDate(n.updated_at)}</span>
                  <span className="min-w-0 truncate text-fg-subtle">{preview || "Sem texto"}</span>
                </span>
                {other && (
                  <span className="mt-1 flex items-center gap-1.5 text-[12px] text-fg-subtle">
                    <Avatar id={n.owner} className="size-4 text-[8px]" /> {PERSON[n.owner].short}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Editor({
  note,
  canEdit,
  targets,
  onBack,
  onOpen,
  onSave,
  onDelete,
  backlinks,
  onSelect,
}: {
  note: PersonalNote;
  canEdit: boolean;
  targets: LinkTarget[];
  onBack: () => void;
  onOpen: (t: LinkTarget) => void;
  onSave: (patch: Partial<PersonalNote>) => void;
  onDelete: () => void;
  backlinks: PersonalNote[];
  onSelect: (id: string) => void;
}) {
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [mode, setMode] = useState<"write" | "read">(canEdit && !note.body ? "write" : "read");
  const [saved, setSaved] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  // Salvamento automático: 700 ms depois de parar de digitar.
  function schedule(next: { title?: string; body?: string }) {
    setSaved(false);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      onSave(next);
      setSaved(true);
    }, 700);
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function flushAndSave(patch: Partial<PersonalNote>) {
    if (timer.current) clearTimeout(timer.current);
    onSave({ title, body, ...patch });
    setSaved(true);
  }

  function toggleLine(i: number) {
    const lines = body.split("\n");
    lines[i] = lines[i].replace(/- \[( |x|X)\]/, (m) => (m.includes(" ]") ? "- [x]" : "- [ ]"));
    const next = lines.join("\n");
    setBody(next);
    flushAndSave({ body: next });
  }

  function insertLink(label: string) {
    const el = area.current;
    const token = `[[${label}]]`;
    const start = el?.selectionStart ?? body.length;
    const end = el?.selectionEnd ?? body.length;
    const next = body.slice(0, start) + token + body.slice(end);
    setBody(next);
    schedule({ body: next });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  const links = extractLinks(body)
    .map((l) => resolveLink(l, targets))
    .filter((t): t is LinkTarget => Boolean(t));
  const linkOptions = targets.filter((t) => t.kind !== "personal_note" || t.id !== note.id).filter((t, i, all) => all.findIndex((o) => o.label === t.label) === i);
  const tool = "grid size-10 place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg aria-pressed:bg-lime/12 aria-pressed:text-fg aria-pressed:ring-2 aria-pressed:ring-lime-deep aria-pressed:ring-inset";

  return (
    <article className="flex h-full min-h-[70dvh] flex-col lg:min-h-0">
      {/* Barra de ferramentas */}
      <div className="flex items-center gap-1 border-b border-line px-2 py-2 md:px-3">
        <button type="button" onClick={onBack} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[15px] font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg lg:hidden">
          <ArrowLeft className="size-4" aria-hidden /> Notas
        </button>
        <span className="hidden items-center gap-1.5 px-3 text-[13px] text-fg-subtle lg:flex">
          {canEdit ? note.shared ? <Users className="size-3.5" aria-hidden /> : <Lock className="size-3.5" aria-hidden /> : <Avatar id={note.owner} className="size-4 text-[8px]" />}
          {canEdit ? (note.shared ? "Compartilhada com a equipe" : "Só você vê") : `De ${PERSON[note.owner].short}, compartilhada`}
        </span>
        <span className="flex-1" />
        {canEdit && (
          <>
            <span className="px-2 text-[13px] text-fg-subtle" aria-live="polite">
              {saved ? "Salvo" : "Salvando…"}
            </span>
            <button
              type="button"
              className={tool}
              aria-pressed={mode === "write"}
              aria-label={mode === "write" ? "Ver como leitura" : "Editar"}
              title={mode === "write" ? "Ver como leitura" : "Editar"}
              onClick={() => {
                if (mode === "write") flushAndSave({});
                setMode(mode === "write" ? "read" : "write");
              }}
            >
              {mode === "write" ? <BookOpen className="size-[18px]" aria-hidden /> : <PenLine className="size-[18px]" aria-hidden />}
            </button>
            <button
              type="button"
              className={tool}
              aria-pressed={note.pinned}
              aria-label={note.pinned ? "Desafixar" : "Fixar no topo"}
              title={note.pinned ? "Desafixar" : "Fixar no topo"}
              onClick={() => flushAndSave({ pinned: !note.pinned })}
            >
              {note.pinned ? <PinOff className="size-[18px]" aria-hidden /> : <Pin className="size-[18px]" aria-hidden />}
            </button>
            <button
              type="button"
              className={tool}
              aria-pressed={note.shared}
              aria-label={note.shared ? "Deixar só comigo" : "Compartilhar com a equipe"}
              title={note.shared ? "Deixar só comigo" : "Compartilhar com a equipe"}
              onClick={() => {
                flushAndSave({ shared: !note.shared });
                toast.success(note.shared ? "Nota agora é só sua" : "Nota compartilhada com a equipe");
              }}
            >
              <Users className="size-[18px]" aria-hidden />
            </button>
            <button type="button" className={cn(tool, "hover:text-danger")} aria-label="Excluir nota" title="Excluir nota" onClick={onDelete}>
              <Trash2 className="size-[18px]" aria-hidden />
            </button>
          </>
        )}
        <button type="button" onClick={onBack} className={cn(tool, "max-lg:hidden")} aria-label="Fechar nota" title="Fechar nota">
          <X className="size-[18px]" aria-hidden />
        </button>
      </div>

      {/* Folha */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[720px] px-5 pt-5 pb-10 md:px-10">
          <p className="text-center text-[13px] text-fg-subtle">{fullDate(note.updated_at)}</p>

          {canEdit ? (
            <textarea
              rows={1}
              value={title}
              onChange={(e) => {
                const v = e.target.value.replace(/\n/g, " ");
                setTitle(v);
                schedule({ title: v, body });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  setMode("write");
                  requestAnimationFrame(() => area.current?.focus());
                }
              }}
              placeholder="Título"
              aria-label="Título"
              className="mt-4 field-sizing-content w-full resize-none overflow-hidden bg-transparent text-[clamp(26px,2.6vw,34px)] leading-[1.15] font-semibold tracking-[-0.03em] break-words text-fg outline-none placeholder:text-fg-subtle focus-visible:outline-none"
            />
          ) : (
            <h2 className="mt-4 text-[clamp(26px,2.6vw,34px)] leading-[1.15] font-semibold tracking-[-0.03em] break-words">{note.title || "Sem título"}</h2>
          )}

          <div className="mt-4">
            {canEdit && mode === "write" ? (
              <textarea
                ref={area}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  schedule({ title, body: e.target.value });
                }}
                aria-label="Texto da nota"
                placeholder={"Escreva livre. Atalhos:\n# Título\n- item de lista\n- [ ] próximo passo\n[[Padaria Exemplo]] liga a nota a um cliente, lead ou projeto"}
                className="field-sizing-content min-h-[45dvh] w-full resize-none bg-transparent text-[16px] leading-relaxed text-fg outline-none placeholder:text-fg-subtle focus-visible:outline-none"
              />
            ) : (
              // Duplo clique no texto abre a edição (como no Notes).
              <div className={cn(canEdit && "cursor-text")} onDoubleClick={() => canEdit && setMode("write")}>
                {body.trim() ? (
                  <NoteBody body={body} targets={targets} onOpen={onOpen} onToggle={canEdit ? toggleLine : undefined} />
                ) : (
                  <p className="text-fg-subtle">{canEdit ? "Nota vazia. Toque no lápis para escrever." : "Nota vazia."}</p>
                )}
              </div>
            )}
          </div>

          {canEdit && mode === "write" && (
            <label className="mt-6 block">
              <span className="sr-only">Ligar a</span>
              <LSelect value="" onChange={(e) => e.target.value && insertLink(e.target.value)} className={cn(inputClass, "field py-2.5 text-[15px] text-fg-muted")}>
                <option value="">Ligar a… (cliente, lead, projeto, nota)</option>
                {GROUPS.map(([kind, groupLabel]) => {
                  const opts = linkOptions.filter((t) => t.kind === kind && (kind !== "person" || t.label.length <= 4));
                  if (opts.length === 0) return null;
                  return (
                    <optgroup key={kind} label={groupLabel}>
                      {opts.map((t) => (
                        <option key={`${t.kind}-${t.id}-${t.label}`} value={t.label}>
                          {t.label}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </LSelect>
            </label>
          )}

          {(links.length > 0 || backlinks.length > 0) && (
            <div className="mt-8 grid gap-5 border-t border-line pt-5 md:grid-cols-2">
              {links.length > 0 && (
                <div>
                  <h3 className="text-[13px] font-semibold text-fg-subtle">Esta nota cita</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {links.map((t) => (
                      <li key={`${t.kind}-${t.id}`}>
                        <button onClick={() => onOpen(t)} className="min-h-9 rounded-pill px-3.5 text-[14px] font-medium text-fg ring-1 ring-line-strong ring-inset hover:bg-surface-2">
                          {t.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {backlinks.length > 0 && (
                <div>
                  <h3 className="text-[13px] font-semibold text-fg-subtle">Citada em</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {backlinks.map((n) => (
                      <li key={n.id}>
                        <button onClick={() => onSelect(n.id)} className="min-h-9 rounded-pill px-3.5 text-[14px] font-medium text-fg ring-1 ring-line-strong ring-inset hover:bg-surface-2">
                          {n.title || "Sem título"}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

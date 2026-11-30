"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Globe, MapPin, MessageCircle, Search, Star, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/lib/store";
import { newId } from "@/lib/dates";
import { SEGMENT_LABEL, advertises, keysOf, segmentOf, type SegmentId, leadSummary, matchLead, neighborhood, noWebsite, readProspectCsv, safeUrl, socialUrl, whatsappUrl, yes, type ParsedProspect } from "@/lib/prospects";
import type { Lead, Prospect, ProspectStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActionButton, EmptyState, Field, PageHeader, SecondaryButton, inputClass } from "@/components/ui-bits";
import { LSelect } from "@/components/lumora-fields";

const STATUS: { id: ProspectStatus; label: string }[] = [
  { id: "novo", label: "Novo" },
  { id: "escolhido", label: "Escolhido" },
  { id: "contatado", label: "Contatado" },
  { id: "convertido", label: "Virou lead" },
  { id: "descartado", label: "Descartado" },
];
const STATUS_LABEL = Object.fromEntries(STATUS.map((s) => [s.id, s.label])) as Record<ProspectStatus, string>;

const SOCIALS = [
  ["instagram", "IG", "Instagram"],
  ["facebook", "FB", "Facebook"],
  ["linkedin", "IN", "LinkedIn"],
  ["tiktok", "TT", "TikTok"],
  ["youtube", "YT", "YouTube"],
  ["x", "X", "X"],
] as const;

type Sort = "intent" | "rating" | "reviews" | "name";
type Filters = { seg: SegmentId | ""; q: string; batch: string; status: string; noSite: boolean; ads: boolean; insta: boolean; minRating: string; minReviews: string; sort: Sort };
const START: Filters = { seg: "", q: "", batch: "", status: "abertos", noSite: false, ads: false, insta: false, minRating: "", minReviews: "", sort: "intent" };

const fmtRating = (n: number | null) => (n == null ? "–" : n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export default function ProspeccaoPage() {
  const { db } = useData();
  const [f, setF] = useState<Filters>(START);
  const [limit, setLimit] = useState(80);
  const [importing, setImporting] = useState<{ fileName: string; rows: ParsedProspect[]; missing: string[] } | null>(null);
  const [discarding, setDiscarding] = useState<Prospect | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setLimit(80);
  };

  const batches = useMemo(() => [...db.prospect_batches].sort((a, b) => b.created_at.localeCompare(a.created_at)), [db.prospect_batches]);
  const all = db.prospects;
  const q = f.q.trim().toLowerCase();
  // Tipo de negócio de cada um (calculado uma vez a partir da categoria do Google).
  const segOf = useMemo(() => new Map(all.map((p) => [p.id, segmentOf(p)])), [all]);
  const { shown, segCounts } = useMemo(() => {
    const minR = f.minRating ? Number(f.minRating) : null;
    const minC = f.minReviews ? Number(f.minReviews) : null;
    const list = all.filter(
      (p) =>
        (f.status === "todos" || (f.status === "abertos" ? p.status !== "descartado" && p.status !== "convertido" : p.status === f.status)) &&
        (!f.batch || p.batch_id === f.batch) &&
        (!f.noSite || noWebsite(p)) &&
        (!f.ads || advertises(p)) &&
        (!f.insta || Boolean(p.instagram.trim())) &&
        (minR == null || (p.review_rating ?? 0) >= minR) &&
        (minC == null || (p.review_count ?? 0) >= minC) &&
        (!q || p.title.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || p.address.toLowerCase().includes(q)),
    );
    const by: Record<Sort, (a: Prospect, b: Prospect) => number> = {
      intent: (a, b) => (b.intent_score ?? -1) - (a.intent_score ?? -1) || (b.review_count ?? 0) - (a.review_count ?? 0),
      rating: (a, b) => (b.review_rating ?? 0) - (a.review_rating ?? 0) || (b.review_count ?? 0) - (a.review_count ?? 0),
      reviews: (a, b) => (b.review_count ?? 0) - (a.review_count ?? 0),
      name: (a, b) => a.title.localeCompare(b.title, "pt-BR"),
    };
    // As abas contam com os outros filtros aplicados; a lista ainda filtra pela aba escolhida.
    const segCounts = new Map<SegmentId, number>();
    for (const p of list) segCounts.set(segOf.get(p.id)!, (segCounts.get(segOf.get(p.id)!) ?? 0) + 1);
    return { shown: list.filter((p) => !f.seg || segOf.get(p.id) === f.seg).sort(by[f.sort]), segCounts };
  }, [all, f, q, segOf]);
  const segTabs = (Object.keys(SEGMENT_LABEL) as SegmentId[]).filter((id) => segCounts.has(id) || f.seg === id);
  const segTotal = [...segCounts.values()].reduce((a, b) => a + b, 0);

  const count = (fn: (p: Prospect) => boolean) => all.filter(fn).length;
  const filtering = JSON.stringify(f) !== JSON.stringify(START);

  async function pickFile(file: File) {
    if (file.size > 15 * 1024 * 1024) {
      toast.error("Arquivo grande demais", { description: "O limite é 15 MB por importação." });
      return;
    }
    const text = await file.text();
    const parsed = readProspectCsv(text);
    if (parsed.rows.length === 0) {
      toast.error("Não encontrei negócios nesse arquivo", { description: "Use o CSV gerado pelo kit do Google Maps (precisa da coluna title)." });
      return;
    }
    setImporting({ fileName: file.name, ...parsed });
  }

  return (
    <div>
      <PageHeader
        kicker="Comercial"
        title="Prospecção"
        description="Listas de negócios tiradas do Google Maps. Filtre, escolha quem vale a pena e transforme em lead."
        action={
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) pickFile(file);
              }}
            />
            <ActionButton onClick={() => fileRef.current?.click()} icon={<Upload className="size-4" aria-hidden />}>
              Importar CSV
            </ActionButton>
          </>
        }
      />

      <div className="gutter max-w-[1240px] pb-16">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Na lista", all.length],
            ["Novos", count((p) => p.status === "novo")],
            ["Escolhidos", count((p) => p.status === "escolhido")],
            ["Viraram lead", count((p) => p.status === "convertido")],
            ["Sem site", count(noWebsite)],
            ["Já anunciam", count(advertises)],
          ].map(([label, n]) => (
            <div key={label} className="rounded-card bg-raised p-4 shadow-card ring-1 ring-line ring-inset">
              <dt className="text-[13px] text-fg-muted">{label}</dt>
              <dd className="mt-1 text-[24px] leading-tight font-semibold tracking-[-0.02em] tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>

        <section aria-label="Filtros" className="mt-8 grid gap-3">
          {all.length > 0 && (
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Tipo de negócio">
              {[["" as const, "Todos", segTotal] as const, ...segTabs.map((id) => [id, SEGMENT_LABEL[id], segCounts.get(id) ?? 0] as const)].map(([id, label, n]) => {
                const on = f.seg === id;
                return (
                  <button
                    key={id || "todos"}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => set("seg", id)}
                    className={cn(
                      "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill px-5 text-[15px] font-medium text-fg-muted ring-1 ring-line-strong ring-inset transition-colors hover:text-fg md:min-h-10",
                      on && "bg-lime/12 text-fg ring-2 ring-lime-deep",
                    )}
                  >
                    {label}
                    <span className="text-[13px] text-fg-subtle tabular-nums">{n}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
            <label className="relative block">
              <span className="sr-only">Buscar</span>
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
              <input className={cn(inputClass, "py-2.5 pl-10 text-[15px]")} placeholder='Buscar nome, categoria ou bairro (ex.: "Dra")' value={f.q} onChange={(e) => set("q", e.target.value)} />
            </label>
            <LSelect aria-label="Lote" className={cn(inputClass, "py-2.5 text-[15px]")} value={f.batch} onChange={(e) => set("batch", e.target.value)}>
              <option value="">Todas as buscas</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({shortDate(b.created_at)})
                </option>
              ))}
            </LSelect>
            <LSelect aria-label="Situação" className={cn(inputClass, "py-2.5 text-[15px]")} value={f.status} onChange={(e) => set("status", e.target.value)}>
              <option value="abertos">Em aberto</option>
              {STATUS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
              <option value="todos">Todos</option>
            </LSelect>
            <LSelect aria-label="Ordenar por" className={cn(inputClass, "py-2.5 text-[15px]")} value={f.sort} onChange={(e) => set("sort", e.target.value as Sort)}>
              <option value="intent">Ordenar: intenção</option>
              <option value="rating">Ordenar: nota</option>
              <option value="reviews">Ordenar: avaliações</option>
              <option value="name">Ordenar: nome</option>
            </LSelect>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["noSite", "Sem site"],
                ["ads", "Já anuncia"],
                ["insta", "Tem Instagram"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={f[k]}
                onClick={() => set(k, !f[k])}
                className={cn(
                  "min-h-10 rounded-pill px-4 text-[14px] font-medium text-fg-muted ring-1 ring-line-strong ring-inset transition-colors hover:text-fg",
                  f[k] && "bg-lime/12 text-fg ring-2 ring-lime-deep",
                )}
              >
                {label}
              </button>
            ))}
            <LSelect aria-label="Nota mínima" className={cn(inputClass, "w-auto min-w-[150px] rounded-pill py-2 text-[14px]")} value={f.minRating} onChange={(e) => set("minRating", e.target.value)}>
              <option value="">Qualquer nota</option>
              <option value="4">Nota 4,0+</option>
              <option value="4.5">Nota 4,5+</option>
              <option value="4.8">Nota 4,8+</option>
              <option value="5">Nota 5,0</option>
            </LSelect>
            <label className="flex items-center gap-2 text-[14px] text-fg-muted">
              Mín. avaliações
              <input inputMode="numeric" className={cn(inputClass, "w-20 rounded-pill py-2 text-[14px]")} value={f.minReviews} onChange={(e) => set("minReviews", e.target.value.replace(/\D/g, ""))} placeholder="0" />
            </label>
            {filtering && (
              <button type="button" onClick={() => setF(START)} className="inline-flex min-h-10 items-center gap-1.5 px-2 text-[14px] font-semibold text-fg underline underline-offset-4">
                <X className="size-4" aria-hidden /> Limpar
              </button>
            )}
            <span className="ml-auto text-[14px] text-fg-muted tabular-nums">
              {shown.length} de {all.length}
            </span>
          </div>
        </section>

        <div className="mt-6">
          {all.length === 0 ? (
            <EmptyState>Nenhuma lista ainda. Gere o CSV com o kit do Google Maps e use Importar CSV.</EmptyState>
          ) : shown.length === 0 ? (
            <EmptyState>Ninguém com esses filtros.</EmptyState>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-card bg-raised shadow-card ring-1 ring-line ring-inset">
              {shown.slice(0, limit).map((p) => (
                <ProspectRow key={p.id} p={p} leads={db.leads} onDiscard={() => setDiscarding(p)} />
              ))}
            </ul>
          )}
          {shown.length > limit && (
            <div className="mt-4 text-center">
              <SecondaryButton onClick={() => setLimit((l) => l + 80)}>Mostrar mais ({shown.length - limit})</SecondaryButton>
            </div>
          )}
        </div>

        {batches.length > 0 && (
          <section className="mt-10" aria-labelledby="lotes">
            <h2 id="lotes" className="text-[19px] font-semibold tracking-[-0.02em]">
              Buscas importadas
            </h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {batches.map((b) => (
                <li key={b.id} className="rounded-card bg-surface-2 px-4 py-3 text-[14px]">
                  <p className="font-semibold break-words text-fg">{b.name}</p>
                  <p className="mt-0.5 text-fg-muted">
                    {shortDate(b.created_at)} · {b.total} {b.total === 1 ? "negócio" : "negócios"} ({b.new_count} novos, {b.updated_count} atualizados)
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <ImportDialog key={importing?.fileName ?? "none"} data={importing} onClose={() => setImporting(null)} />
      <DiscardDialog key={discarding?.id ?? "none-d"} p={discarding} onClose={() => setDiscarding(null)} />
    </div>
  );
}

function ProspectRow({ p, leads, onDiscard }: { p: Prospect; leads: Lead[]; onDiscard: () => void }) {
  const { insert, update } = useData();
  const router = useRouter();
  const lead = matchLead(p, leads);
  const wa = whatsappUrl(p.phone);
  const site = safeUrl(p.website);
  const bairro = neighborhood(p.address);
  const score = p.intent_score;
  const closed = p.status === "convertido" || p.status === "descartado";

  function toLead() {
    const id = newId("lead");
    insert("leads", { id, name: p.title, front: "Studio", stage: "contato", source: "Google Maps (kit)", summary: leadSummary(p), value_estimate: null, value_kind: "mensal", lost_reason: null, updated_at: new Date().toISOString() });
    update("prospects", p.id, { status: "convertido", lead_id: id, updated_at: new Date().toISOString() });
    toast.success("Virou lead no Pipeline", { description: p.title, action: { label: "Abrir Pipeline", onClick: () => router.push("/pipeline") } });
  }

  return (
    <li className={cn("grid gap-3 px-5 py-4 md:px-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(232px,1.3fr)_auto] lg:items-center", closed && "opacity-60")}>
      {/* Quem é */}
      <div className="min-w-0">
        <p className="text-[16px] leading-snug font-semibold break-words text-fg">{p.title}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-fg-muted">
          {p.category && <span className="break-words">{p.category}</span>}
          {(bairro || p.address) && (
            <span className="inline-flex min-w-0 items-center gap-1" title={p.address}>
              <MapPin className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{bairro || p.address}</span>
            </span>
          )}
        </p>
        <p className="mt-1.5 flex flex-wrap gap-1.5">
          {p.status !== "novo" && <span className={cn("rounded-pill px-2 py-0.5 text-[12px] font-semibold", p.status === "convertido" ? "bg-lime text-navy" : p.status === "descartado" ? "bg-surface-2 text-fg-muted" : "bg-lime/12 text-fg ring-1 ring-lime-deep ring-inset")}>{STATUS_LABEL[p.status]}</span>}
          {lead && p.status !== "convertido" && (
            <span className="rounded-pill bg-surface-2 px-2 py-0.5 text-[12px] font-semibold text-warn" title={`Lead: ${lead.name}`}>
              Já está no Pipeline
            </span>
          )}
          {p.discard_reason && <span className="text-[12px] text-fg-subtle">Motivo: {p.discard_reason}</span>}
        </p>
      </div>

      {/* Google e anúncios */}
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className="inline-flex items-center gap-1 font-semibold text-fg tabular-nums" title={`${fmtRating(p.review_rating)} de nota em ${p.review_count ?? 0} avaliações`}>
          <Star className="size-3.5 fill-current text-accent-text" aria-hidden /> {fmtRating(p.review_rating)}
          <span className="font-normal text-fg-muted">({p.review_count ?? 0})</span>
        </span>
        {score != null && (
          <span className={cn("rounded-pill px-2 py-0.5 font-semibold tabular-nums", score >= 60 ? "bg-lime text-navy" : score >= 30 ? "bg-lime/12 text-fg ring-1 ring-lime-deep ring-inset" : "bg-surface-2 text-fg-muted")} title="Intenção (0 a 100): quanto já investe em marketing">
            {Math.round(score)}
          </span>
        )}
        {yes(p.fb_pixel) && <span className="rounded-pill bg-surface-2 px-2 py-0.5 font-medium text-fg">Meta Pixel</span>}
        {yes(p.google_ads_tag) && <span className="rounded-pill bg-surface-2 px-2 py-0.5 font-medium text-fg">Google Ads</span>}
      </div>

      {/* Contato */}
      <div className="flex flex-wrap items-center gap-1.5">
        {wa ? (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-pill bg-surface-2 px-3 text-[13px] font-semibold text-fg hover:bg-lime/12" title={p.phone}>
            <MessageCircle className="size-4" aria-hidden /> WhatsApp
          </a>
        ) : (
          p.phone && <span className="text-[13px] text-fg-muted tabular-nums">{p.phone}</span>
        )}
        {site ? (
          <a href={site} target="_blank" rel="noopener noreferrer" className="grid size-9 place-items-center rounded-full bg-surface-2 text-fg hover:bg-lime/12" title={`Site: ${p.website}`} aria-label="Abrir o site">
            <Globe className="size-4" aria-hidden />
          </a>
        ) : (
          <span className="rounded-pill px-2 py-0.5 text-[12px] font-semibold text-warn ring-1 ring-line-strong ring-inset">Sem site</span>
        )}
        {SOCIALS.map(([k, short, name]) => {
          const url = p[k] ? socialUrl(k, p[k]) : null;
          return url ? (
            <a key={k} href={url} target="_blank" rel="noopener noreferrer" className="grid size-9 place-items-center rounded-full bg-surface-2 text-[11px] font-bold text-fg hover:bg-lime/12" title={name} aria-label={`Abrir ${name}`}>
              {short}
            </a>
          ) : null;
        })}
      </div>

      {/* Ações */}
      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        {p.status === "convertido" ? (
          <button type="button" onClick={() => router.push("/pipeline")} className="min-h-9 rounded-pill px-3 text-[13px] font-semibold text-fg ring-1 ring-line-strong ring-inset hover:bg-surface-2">
            Ver no Pipeline
          </button>
        ) : (
          <>
            <LSelect aria-label={`Situação de ${p.title}`} className="min-h-9 w-[130px] rounded-pill bg-transparent px-3 text-[13px] ring-1 ring-line-strong ring-inset" value={p.status} onChange={(e) => update("prospects", p.id, { status: e.target.value as ProspectStatus, discard_reason: e.target.value === "descartado" ? p.discard_reason : null, updated_at: new Date().toISOString() })}>
              {STATUS.filter((s) => s.id !== "convertido").map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </LSelect>
            {p.status !== "descartado" && (
              <button type="button" onClick={onDiscard} className="min-h-9 rounded-pill px-3 text-[13px] font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
                Descartar
              </button>
            )}
            <button
              type="button"
              onClick={toLead}
              disabled={Boolean(lead)}
              title={lead ? `Já está no Pipeline como ${lead.name}` : undefined}
              className="min-h-9 rounded-pill bg-action px-4 text-[13px] font-semibold text-on-action shadow-cta transition-transform active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
            >
              Virar lead
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function ImportDialog({ data, onClose }: { data: { fileName: string; rows: ParsedProspect[]; missing: string[] } | null; onClose: () => void }) {
  const { db, me, insert, upsertMany } = useData();
  const [name, setName] = useState(() => {
    const base = (data?.fileName ?? "").replace(/\.csv$/i, "").replace(/[-_]+/g, " ").trim();
    return base ? base[0].toUpperCase() + base.slice(1) : "";
  });
  const [busy, setBusy] = useState(false);
  // Casa com quem já está na lista por qualquer chave (place_id, telefone, nome + endereço).
  const existing = useMemo(() => {
    const m = new Map<string, Prospect>();
    for (const p of db.prospects) for (const k of [p.dedupe_key, ...keysOf(p)]) if (!m.has(k)) m.set(k, p);
    return m;
  }, [db.prospects]);
  const rows = data?.rows ?? [];
  const findOld = (r: ParsedProspect) => keysOf(r).map((k) => existing.get(k)).find(Boolean);
  const known = rows.filter((r) => findOld(r)).length;

  async function run() {
    if (!data) return;
    setBusy(true);
    const now = new Date().toISOString();
    const batchId = newId("lote");
    await insert("prospect_batches", { id: batchId, name: name.trim() || data.fileName, file_name: data.fileName.slice(0, 200), source: "Google Maps (kit)", total: rows.length, new_count: rows.length - known, updated_count: known, created_by: me, created_at: now });
    // Quem já existe mantém id, lote de origem, situação e ligação com o lead; só os dados do Google são atualizados.
    // Colunas que não vieram no arquivo (ou vieram vazias em place_id/link) não apagam o que já existia.
    const absent = new Set(data.missing);
    const out: Prospect[] = rows.map((r) => {
      const old = findOld(r);
      if (!old) return { ...r, id: newId("prospect"), batch_id: batchId, status: "novo", discard_reason: null, lead_id: null, created_at: now, updated_at: now };
      const fresh = Object.fromEntries(Object.entries(r).filter(([k, v]) => !absent.has(k) && !((k === "place_id" || k === "link") && v === "")));
      return { ...old, ...fresh, dedupe_key: r.dedupe_key.startsWith("pid:") ? r.dedupe_key : old.dedupe_key, updated_at: now };
    });
    const ok = await upsertMany("prospects", out);
    setBusy(false);
    if (ok) {
      toast.success(`${rows.length} negócios importados`, { description: `${rows.length - known} novos, ${known} já estavam na lista.` });
      onClose();
    }
  }

  return (
    <Dialog open={Boolean(data)} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="rounded-panel bg-surface p-7 sm:max-w-lg">
        {data && (
          <>
            <DialogHeader>
              <p className="kicker">Importar lista</p>
              <DialogTitle className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.03em] text-fg">{rows.length} negócios no arquivo</DialogTitle>
              <DialogDescription className="text-[15px] text-fg-muted">
                {rows.length - known} novos e {known} que já estavam na lista (esses só têm os dados do Google atualizados).
              </DialogDescription>
            </DialogHeader>
            <form
              className="mt-2 grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                run();
              }}
            >
              <Field label="Nome da busca">
                <input required className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Dentistas de estética na Zona Leste" />
              </Field>
              <p className="text-[13px] break-all text-fg-subtle">Arquivo: {data.fileName}</p>
              {data.missing.length > 0 && <p className="rounded-field bg-surface-2 px-4 py-3 text-[14px] text-warn">Colunas que não vieram no arquivo (ficam em branco): {data.missing.join(", ")}.</p>}
              <div className="mt-2 flex flex-wrap justify-end gap-3">
                <SecondaryButton type="button" onClick={onClose} disabled={busy}>
                  Cancelar
                </SecondaryButton>
                <ActionButton type="submit" disabled={busy}>
                  {busy ? "Importando…" : "Importar"}
                </ActionButton>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DiscardDialog({ p, onClose }: { p: Prospect | null; onClose: () => void }) {
  const { update } = useData();
  const [reason, setReason] = useState("");
  return (
    <Dialog open={Boolean(p)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-panel bg-surface p-7 sm:max-w-md">
        {p && (
          <>
            <DialogHeader>
              <p className="kicker">Descartar</p>
              <DialogTitle className="mt-2 text-[24px] leading-tight font-semibold tracking-[-0.03em] break-words text-fg">{p.title}</DialogTitle>
              <DialogDescription className="text-[15px] text-fg-muted">Ele sai da lista em aberto. Dá para voltar pela situação Descartado.</DialogDescription>
            </DialogHeader>
            <form
              className="mt-2 grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                update("prospects", p.id, { status: "descartado", discard_reason: reason.trim() || null, updated_at: new Date().toISOString() });
                toast("Descartado", { description: p.title, action: { label: "Desfazer", onClick: () => update("prospects", p.id, { status: p.status, discard_reason: p.discard_reason }) } });
                onClose();
              }}
            >
              <Field label="Motivo (opcional)">
                <input autoFocus className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: rede grande, fora da região, já tem agência" />
              </Field>
              <div className="flex flex-wrap justify-end gap-3">
                <SecondaryButton type="button" onClick={onClose}>
                  Cancelar
                </SecondaryButton>
                <ActionButton type="submit">Descartar</ActionButton>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

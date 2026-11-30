import type { Lead, Prospect } from "./types";

/**
 * Prospecção: leitura do CSV do kit google-maps-scraper e funções de apoio.
 * Tudo aqui trata o conteúdo como texto de terceiros: nada vira HTML, e link só sai se for http(s).
 */

/** CSV (RFC 4180): aspas, vírgulas e quebras de linha dentro de aspas, BOM no começo. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** O kit põe ' na frente de células que parecem fórmula (proteção para planilha): tira. */
const clean = (v: string | undefined) => (v ?? "").replace(/^'/, "").trim();

const num = (v: string) => {
  const n = Number(v.replace(",", "."));
  return v === "" || Number.isNaN(n) ? null : n;
};

export const digits = (s: string) => s.replace(/\D/g, "");
export const normName = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Todas as chaves de um negócio, da mais forte para a mais fraca: place_id, telefone (dígitos), nome + endereço. */
export function keysOf(p: Pick<Prospect, "place_id" | "phone" | "title" | "address">) {
  const keys: string[] = [];
  if (p.place_id) keys.push(`pid:${p.place_id}`);
  const d = digits(p.phone);
  if (d.length >= 8) keys.push(`tel:${d.slice(-11)}`);
  keys.push(`nome:${normName(p.title)}|${normName(p.address)}`);
  return keys;
}

/** Chave gravada para não duplicar (a mais forte disponível). */
export const dedupeKey = (p: Pick<Prospect, "place_id" | "phone" | "title" | "address">) => keysOf(p)[0];

/** Sem site de verdade: vazio ou um endereço que não é http(s). */
export const noWebsite = (p: Pick<Prospect, "website">) => !safeUrl(p.website);

export const CSV_FIELDS = [
  "title", "phone", "emails", "website", "category", "address", "review_rating", "review_count",
  "instagram", "facebook", "linkedin", "tiktok", "youtube", "x",
  "fb_pixel", "google_ads_tag", "analytics", "bing_ads", "linkedin_insight", "tiktok_pixel", "cms", "mobile_friendly", "intent_score",
  "place_id", "link",
] as const;

export type ParsedProspect = Omit<Prospect, "id" | "batch_id" | "status" | "discard_reason" | "lead_id" | "created_at" | "updated_at">;

/** Lê o CSV e devolve as linhas já limpas. Precisa ter pelo menos a coluna "title". */
export function readProspectCsv(text: string): { rows: ParsedProspect[]; missing: string[] } {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], missing: ["title"] };
  const head = table[0].map((h) => clean(h).toLowerCase());
  const col = (name: string) => head.indexOf(name);
  if (col("title") < 0) return { rows: [], missing: ["title"] };
  const missing = CSV_FIELDS.filter((f) => !["place_id", "link"].includes(f) && col(f) < 0);
  const rows: ParsedProspect[] = [];
  for (const r of table.slice(1)) {
    const get = (name: string) => (col(name) >= 0 ? clean(r[col(name)]) : "");
    const title = get("title");
    if (!title) continue;
    const p = {
      title,
      phone: get("phone"),
      emails: get("emails"),
      website: get("website"),
      category: get("category"),
      address: get("address"),
      review_rating: num(get("review_rating")),
      review_count: num(get("review_count")),
      instagram: get("instagram"),
      facebook: get("facebook"),
      linkedin: get("linkedin"),
      tiktok: get("tiktok"),
      youtube: get("youtube"),
      x: get("x"),
      fb_pixel: get("fb_pixel"),
      google_ads_tag: get("google_ads_tag"),
      analytics: get("analytics"),
      bing_ads: get("bing_ads"),
      linkedin_insight: get("linkedin_insight"),
      tiktok_pixel: get("tiktok_pixel"),
      cms: get("cms"),
      mobile_friendly: get("mobile_friendly"),
      intent_score: num(get("intent_score")),
      place_id: get("place_id"),
      link: get("link"),
    };
    rows.push({ ...p, review_count: p.review_count == null ? null : Math.round(p.review_count), dedupe_key: dedupeKey(p) });
  }
  // A mesma chave duas vezes no arquivo: fica a primeira.
  const seen = new Set<string>();
  return { rows: rows.filter((p) => !seen.has(p.dedupe_key) && seen.add(p.dedupe_key)), missing };
}

/** "yes" do kit (também aceita sim/true/1). */
export const yes = (v: string) => /^(yes|sim|true|1|y)$/i.test(v.trim());
export const advertises = (p: Prospect) => yes(p.fb_pixel) || yes(p.google_ads_tag);

/** Só deixa sair link http(s). */
export function safeUrl(u: string): string | null {
  const v = u.trim().split(/[\s,]+/)[0] ?? "";
  if (/^https?:\/\/[^\s"'<>]+$/i.test(v)) return v;
  if (/^www\.[^\s"'<>]+$/i.test(v)) return `https://${v}`;
  return null;
}

/** Instagram pode vir como URL ou @perfil. */
export function socialUrl(kind: "instagram" | "facebook" | "linkedin" | "tiktok" | "youtube" | "x", v: string): string | null {
  const url = safeUrl(v);
  if (url) return url;
  const handle = v.trim().replace(/^@/, "");
  if (!/^[A-Za-z0-9_.]{2,40}$/.test(handle)) return null;
  const base = { instagram: "https://instagram.com/", facebook: "https://facebook.com/", linkedin: null, tiktok: "https://tiktok.com/@", youtube: "https://youtube.com/@", x: "https://x.com/" }[kind];
  return base ? base + handle : null;
}

/** wa.me a partir só dos dígitos; número brasileiro sem DDI ganha 55. */
export function whatsappUrl(phone: string): string | null {
  let d = digits(phone);
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (d.length < 12 || d.length > 13) return null;
  return `https://wa.me/${d}`;
}

/** Bairro a partir do endereço do Google ("Rua X, 10 - Tatuapé, São Paulo - SP, 03000-000"). */
export function neighborhood(address: string) {
  const parts = address.split(" - ");
  if (parts.length >= 2) {
    const n = parts[1].split(",")[0].trim();
    if (n && !/^\d/.test(n) && n.length <= 40) return n;
  }
  return "";
}

/** O prospect já está no Pipeline? Compara telefone (8 últimos dígitos no resumo do lead) e nome. */
export function matchLead(p: Prospect, leads: Lead[]): Lead | null {
  if (p.lead_id) return leads.find((l) => l.id === p.lead_id) ?? null;
  const tail = digits(p.phone).slice(-8);
  const name = normName(p.title);
  return (
    leads.find((l) => {
      if (tail.length === 8 && digits(l.summary).includes(tail)) return true;
      const ln = normName(l.name);
      return ln.length >= 5 && name.length >= 5 && (ln === name || (ln.length >= 8 && name.includes(ln)) || (name.length >= 8 && ln.includes(name)));
    }) ?? null
  );
}

/** Resumo que vai para o lead criado a partir do prospect. */
export function leadSummary(p: Prospect) {
  const bits = [
    p.category,
    neighborhood(p.address) || p.address,
    p.review_rating != null ? `Google ${String(p.review_rating).replace(".", ",")}${p.review_count != null ? ` (${p.review_count})` : ""}` : "",
    p.phone ? `Telefone ${p.phone}` : "",
    p.website ? `Site ${p.website}` : "Sem site",
    p.instagram ? `Instagram ${p.instagram}` : "",
    advertises(p) ? "Já anuncia (pixel ou Google Ads)" : "",
  ].filter(Boolean);
  return `${bits.join(". ")}. Veio da Prospecção (Google Maps).`;
}

/**
 * Tipo de negócio a partir da categoria do Google (que vem escrita de vários jeitos).
 * A ordem importa: "Dentista estético" é dentista, não beleza; "chaveiro automotivo" é chaveiro.
 */
export const SEGMENTS = [
  { id: "dentistas", label: "Dentistas", match: /dent|odont|ortodon|implant|endodon|periodon|protese dent/ },
  { id: "comida", label: "Restaurantes e comida", match: /restaurant|sushi|japon|pizz|lanchon|hamburg|\bbar\b|botec|comida|culinar|delivery|padaria|cafeter|\bcafe\b|doceria|confeit|churrasc|acai|sorvet|temaker|marmit|food|bistro|cozinha|esfih|shawarm|pastel|izakaya|bufe|buffet|rotisser|adega/ },
  { id: "chaveiros", label: "Chaveiros", match: /chaveir|fechadur/ },
  { id: "beleza", label: "Beleza e estética", match: /salao|barbear|estetic|beleza|cabeleir|manicure|sobrancel|depila|\bspa\b|unha|maquia|cilio|tatu/ },
  { id: "saude", label: "Saúde", match: /clinica|medic|psicolog|fisioter|nutri|pediatr|laborat|fonoaud|dermat|oftalm|ortoped|cardio|ginec|hospital|consultorio|terapia/ },
  { id: "pet", label: "Pet", match: /\bpet\b|veterin|banho e tosa|animais/ },
  { id: "fitness", label: "Academias", match: /academia|crossfit|pilates|yoga|personal|treino|luta|beach tennis|quadra/ },
  { id: "auto", label: "Automotivo", match: /oficina|mecanic|autopec|auto pec|borrachar|funilar|lava rapido|automotiv|pneu|auto escola|autoescola/ },
] as const;

export type SegmentId = (typeof SEGMENTS)[number]["id"] | "outros";

export const SEGMENT_LABEL: Record<SegmentId, string> = { ...Object.fromEntries(SEGMENTS.map((s) => [s.id, s.label])), outros: "Outros" } as Record<SegmentId, string>;

export function segmentOf(p: Pick<Prospect, "category" | "title">): SegmentId {
  const cat = normName(p.category);
  const hit = SEGMENTS.find((s) => s.match.test(cat)) ?? (cat ? undefined : SEGMENTS.find((s) => s.match.test(normName(p.title))));
  return hit?.id ?? "outros";
}

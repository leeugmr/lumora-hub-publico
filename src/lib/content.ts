import type { Post } from "./types";

// Sugestões dos campos do post. Tudo é texto livre: o que a equipe digitar
// uma vez passa a aparecer como sugestão (ver `suggestions`).
export const CONTENT_TYPES = [
  "Educativo",
  "Dica rápida",
  "Bastidores",
  "Institucional",
  "Apresentação de serviço",
  "Portfólio",
  "Prova social",
  "Oferta",
  "Engajamento",
  "Tendência",
  "Data comemorativa",
  "Collab",
];

export const POST_FORMATS = ["Arte única", "Arte única + legenda", "Carrossel", "Reel", "Stories", "Vídeo longo", "Texto", "Live"];

export const POST_CHANNELS = ["Instagram", "Instagram e LinkedIn", "Instagram Stories", "LinkedIn", "TikTok", "YouTube", "Facebook", "WhatsApp"];

export const POST_GOALS = ["Alcance", "Engajamento", "Autoridade", "Relacionamento", "Conversão", "Institucional"];

/** Cada ciclo tem 3 semanas: a semana 4 vira a semana 1 do ciclo seguinte (regra do Leo, 2026-11-25). */
export const WEEKS_PER_CYCLE = 3;

export function rollWeek(cycle: number, week: number) {
  const w = Math.max(1, Math.floor(week));
  return { cycle: cycle + Math.floor((w - 1) / WEEKS_PER_CYCLE), week: ((w - 1) % WEEKS_PER_CYCLE) + 1 };
}

const WEEKDAYS: Post["weekday"][] = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];

/** Dia da semana de uma data AAAA-MM-DD (sem fuso). */
export function weekdayOf(iso: string): Post["weekday"] {
  const [y, m, d] = iso.split("-").map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}

/** Sugestões = lista base + valores já usados nos posts, sem repetir. */
export function suggestions(posts: Post[], pick: (p: Post) => string, base: string[]) {
  const seen = new Set(base.map((b) => b.toLowerCase()));
  const extra: string[] = [];
  for (const p of posts) {
    const v = pick(p).trim();
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      extra.push(v);
    }
  }
  return [...base, ...extra.sort((a, b) => a.localeCompare(b, "pt-BR"))];
}

export function parseTags(text: string) {
  return [...new Set(text.split(",").map((t) => t.trim()).filter(Boolean))];
}

export function emptyPost(id: string, over: Partial<Post> = {}): Post {
  return {
    id,
    cycle: 1,
    week: 1,
    weekday: "seg",
    front: "Studio",
    title: "",
    format: "",
    brief: "",
    visual: "",
    channel: "Instagram",
    status: "nao iniciado",
    owner: null,
    link: null,
    blocked_by: null,
    client_id: null,
    content_type: "",
    goal: "",
    publish_date: null,
    publish_time: null,
    caption: "",
    cta: "",
    hashtags: "",
    refs: "",
    tags: [],
    banked: false,
    ...over,
  };
}

// Horas: categorias, leitura e escrita de durações, períodos e o cronômetro (guardado no aparelho).
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { addDays, todayISO } from "./dates";
import type { Task, TaskArea, TimeCategory, TimeEntry } from "./types";

/** Categorias propostas pela Bea em 2026-11-24 (status: proposto; dá para mudar aqui e no check do banco). */
export const TIME_CATEGORIES: { id: TimeCategory; label: string }[] = [
  { id: "reuniao", label: "Reunião" },
  { id: "comercial", label: "Comercial e prospecção" },
  { id: "criacao", label: "Criação e design" },
  { id: "operacional", label: "Operacional" },
  { id: "estrategia", label: "Estratégia" },
];

export const CATEGORY_LABEL = Object.fromEntries(TIME_CATEGORIES.map((c) => [c.id, c.label])) as Record<TimeCategory, string>;

export const SOURCE_LABEL: Record<TimeEntry["source"], string> = { manual: "Lançado", tarefa: "Tarefa", cronometro: "Cronômetro" };

/** Atalhos da janelinha ao concluir tarefa. */
export const QUICK_DURATIONS = [15, 30, 60, 120] as const;

const AREA_CATEGORY: Record<TaskArea, TimeCategory> = {
  comercial: "comercial",
  conteudo: "criacao",
  clientes: "operacional",
  projetos: "operacional",
  operacao: "operacional",
};

export function categoryForTask(task: Pick<Task, "area">): TimeCategory {
  return AREA_CATEGORY[task.area] ?? "operacional";
}

/** Liga o registro ao lead/cliente/projeto da tarefa (post e decisão ficam sem vínculo). */
export function refForTask(task: Pick<Task, "ref_type" | "ref_id">): Pick<TimeEntry, "ref_type" | "ref_id"> {
  if (task.ref_type === "lead" || task.ref_type === "client" || task.ref_type === "project") return { ref_type: task.ref_type, ref_id: task.ref_id };
  return { ref_type: null, ref_id: null };
}

/** 90 → "1h30", 30 → "30 min", 120 → "2h". */
export function fmtMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, "0")}`;
}

/** Total em horas para cartões: 0 → "0h", 95 → "1h35". */
export function fmtTotal(min: number) {
  return min === 0 ? "0h" : fmtMinutes(min);
}

function clockToMin(h: string, m?: string) {
  const hh = Number(h);
  const mm = m ? Number(m) : 0;
  if (hh > 23 || mm > 59) return null;
  return hh * 60 + mm;
}

/**
 * Lê o que a pessoa escreveu e devolve minutos (ou null).
 * Aceita "1h30", "1h 30min", "2h", "45min", "45", "1:30", "1,5h" e intervalos "9h-10h30", "9:00 às 10:30".
 */
export function parseDuration(raw: string): number | null {
  const s = raw.trim().toLowerCase().replace(",", ".").replace(/\s+/g, " ");
  if (!s) return null;
  let min: number | null = null;

  const range = s.match(/^(\d{1,2})(?:[h:](\d{2})?)?\s*(?:-|–|a|às|as|até)\s*(\d{1,2})(?:[h:](\d{2})?)?$/);
  const hm = s.match(/^(\d+(?:\.\d+)?)\s*h(?:oras?)?\s*(?:(\d{1,2})\s*(?:m|min|minutos?)?)?$/);
  const colon = s.match(/^(\d{1,2}):(\d{2})$/);
  const onlyMin = s.match(/^(\d+)\s*(?:m|min|mins|minutos?)?$/);
  const decimal = s.match(/^(\d+\.\d+)$/);

  if (range) {
    const a = clockToMin(range[1], range[2]);
    const b = clockToMin(range[3], range[4]);
    if (a != null && b != null) min = b > a ? b - a : b + 1440 - a;
  } else if (hm) {
    min = Math.round(Number(hm[1]) * 60) + (hm[2] ? Number(hm[2]) : 0);
  } else if (colon) {
    min = Number(colon[1]) * 60 + Number(colon[2]);
  } else if (onlyMin) {
    min = Number(onlyMin[1]);
  } else if (decimal) {
    min = Math.round(Number(decimal[1]) * 60);
  }
  if (min == null || !Number.isFinite(min) || min <= 0 || min > 1440) return null;
  return min;
}

export type Period = "hoje" | "semana" | "mes";

/** Intervalo [de, até] em AAAA-MM-DD. Semana começa na segunda. */
export function periodRange(period: Period, today = todayISO()): [string, string] {
  if (period === "hoje") return [today, today];
  const [y, m, d] = today.split("-").map(Number);
  if (period === "semana") {
    const weekday = new Date(y, m - 1, d).getDay(); // 0 = domingo
    const monday = addDays(today, weekday === 0 ? -6 : 1 - weekday);
    return [monday, addDays(monday, 6)];
  }
  const last = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, "0");
  return [`${y}-${mm}-01`, `${y}-${mm}-${String(last).padStart(2, "0")}`];
}

export function inPeriod(entries: TimeEntry[], period: Period, today = todayISO()) {
  const [from, to] = periodRange(period, today);
  return entries.filter((e) => e.day >= from && e.day <= to);
}

export function sumMinutes(entries: TimeEntry[]) {
  return entries.reduce((s, e) => s + e.minutes, 0);
}

// ---------- Cronômetro livre ----------
// Fica no aparelho (localStorage): sobrevive a recarregar e fechar a aba. Um por aparelho.

export type RunningTimer = { start: number; description: string; category: TimeCategory };

const TIMER_KEY = "lumora-hub:timer";
const TIMER_EVENT = "lumora-hub:timer";

function readTimer(): RunningTimer | null {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    return raw ? (JSON.parse(raw) as RunningTimer) : null;
  } catch {
    return null;
  }
}

let cachedRaw: string | null | undefined;
let cachedTimer: RunningTimer | null = null;

function snapshot(): RunningTimer | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(TIMER_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedTimer = raw ? readTimer() : null;
  }
  return cachedTimer;
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(TIMER_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(TIMER_EVENT, cb);
  };
}

function writeTimer(t: RunningTimer | null) {
  try {
    if (t) localStorage.setItem(TIMER_KEY, JSON.stringify(t));
    else localStorage.removeItem(TIMER_KEY);
  } catch {
    /* sem armazenamento: o cronômetro não funciona neste aparelho */
  }
  window.dispatchEvent(new Event(TIMER_EVENT));
}

export function useTimer() {
  const timer = useSyncExternalStore(subscribe, snapshot, () => null);
  const start = useCallback((description: string, category: TimeCategory) => writeTimer({ start: Date.now(), description, category }), []);
  const clear = useCallback(() => writeTimer(null), []);
  return { timer, start, clear };
}

/** Relógio que anda a cada `ms` enquanto `on` for verdadeiro. */
export function useNow(on: boolean, ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [on, ms]);
  return now;
}

/** 3723000 ms → "1:02:03". */
export function fmtElapsed(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

"use client";

import { useMemo, useState } from "react";
import { useData } from "@/lib/store";
import { PEOPLE } from "@/lib/people";
import { dueLabel, todayISO } from "@/lib/dates";
import { CATEGORY_LABEL, SOURCE_LABEL, TIME_CATEGORIES, fmtMinutes, fmtTotal, inPeriod, sumMinutes, type Period } from "@/lib/hours";
import type { TimeEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/brand";
import { EntryComposer, EntryDialog, TimerCard, useTimeRefName } from "@/components/time";
import { EmptyState, PageHeader, SectionTitle, Segmented } from "@/components/ui-bits";

const PERIOD_TEXT: Record<Period, string> = { hoje: "hoje", semana: "nesta semana", mes: "neste mês" };

export default function HorasPage() {
  const { db, me } = useData();
  const [view, setView] = useState<"mine" | "team">("mine");
  const [period, setPeriod] = useState<Period>("semana");
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const today = todayISO();

  const entries = useMemo(() => inPeriod(db.time_entries, period, today), [db.time_entries, period, today]);
  const mine = useMemo(() => entries.filter((e) => e.person === me), [entries, me]);

  if (!me) return null;

  return (
    <div>
      <PageHeader kicker="Horas" title="Banco de horas" description="Quanto tempo cada um dedica à Lumora: o que veio das tarefas concluídas e o que foi lançado na mão." />

      <div className="gutter grid max-w-[960px] grid-cols-[minmax(0,1fr)] gap-6">
        <TimerCard />
        <EntryComposer />

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label="Visão"
            value={view}
            onChange={setView}
            options={[
              ["mine", "Minhas"],
              ["team", "Equipe"],
            ]}
          />
          <Segmented
            label="Período"
            value={period}
            onChange={setPeriod}
            options={[
              ["hoje", "Hoje"],
              ["semana", "Esta semana"],
              ["mes", "Este mês"],
            ]}
          />
        </div>

        {view === "mine" ? <MineView entries={mine} period={period} onOpen={setEditing} /> : <TeamView entries={entries} period={period} />}
      </div>

      <EntryDialog entry={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function Tile({ label, value, hint, strong }: { label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <div className={cn("rounded-card p-4 shadow-card ring-1 ring-inset", strong ? "on-ink bg-ink text-on-ink ring-white/10" : "bg-raised ring-line")}>
      <dt className={cn("text-[13px]", strong ? "text-fog" : "text-fg-muted")}>{label}</dt>
      <dd className={cn("mt-1 text-[26px] leading-tight font-semibold tracking-[-0.02em] tabular-nums", strong && "text-lime-glow")}>{value}</dd>
      {hint && <dd className={cn("mt-1 text-[13px]", strong ? "text-fog" : "text-fg-subtle")}>{hint}</dd>}
    </div>
  );
}

/** Barras por categoria: trilho no papel, preenchimento lima. */
function CategoryBars({ entries }: { entries: TimeEntry[] }) {
  const total = sumMinutes(entries);
  const rows = TIME_CATEGORIES.map((c) => ({ ...c, min: sumMinutes(entries.filter((e) => e.category === c.id)) }))
    .filter((r) => r.min > 0)
    .sort((a, b) => b.min - a.min);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="por-categoria">
      <SectionTitle id="por-categoria">Por categoria</SectionTitle>
      <ul className="mt-3 grid gap-3">
        {rows.map((r) => {
          const pct = Math.round((r.min / total) * 100);
          return (
            <li key={r.id} className="grid grid-cols-[minmax(0,180px)_1fr_auto] items-center gap-3 text-[15px]">
              <span className="truncate text-fg">{r.label}</span>
              <span className="h-2.5 overflow-hidden rounded-pill bg-surface-2" aria-hidden>
                <span className="block h-full rounded-pill bg-lime" style={{ width: `${Math.max(pct, 3)}%` }} />
              </span>
              <span className="text-fg-muted tabular-nums">
                {fmtMinutes(r.min)} <span className="text-fg-subtle">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MineView({ entries, period, onOpen }: { entries: TimeEntry[]; period: Period; onOpen: (e: TimeEntry) => void }) {
  const refName = useTimeRefName();
  const total = sumMinutes(entries);
  const fromTasks = sumMinutes(entries.filter((e) => e.source === "tarefa"));
  const loose = total - fromTasks;

  const days = useMemo(() => {
    const map = new Map<string, TimeEntry[]>();
    [...entries]
      .sort((a, b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at))
      .forEach((e) => map.set(e.day, [...(map.get(e.day) ?? []), e]));
    return [...map.entries()];
  }, [entries]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Tile strong label={`Suas horas ${PERIOD_TEXT[period]}`} value={fmtTotal(total)} hint={`${entries.length} ${entries.length === 1 ? "registro" : "registros"}`} />
        <Tile label="De tarefas concluídas" value={fmtTotal(fromTasks)} />
        <Tile label="Avulsas e cronômetro" value={fmtTotal(loose)} />
      </dl>

      {entries.length === 0 ? (
        <EmptyState>Nada registrado {PERIOD_TEXT[period]}. Lance acima o que você fez ou conclua uma tarefa e diga quanto tempo levou.</EmptyState>
      ) : (
        <>
          <CategoryBars entries={entries} />
          <section aria-labelledby="historico" className="grid gap-8">
            <SectionTitle id="historico" count={entries.length}>
              Histórico
            </SectionTitle>
            {days.map(([day, list]) => (
              <div key={day}>
                <h3 className="flex items-baseline justify-between border-b border-line-strong pb-2 text-[15px] font-semibold text-fg">
                  <span>{dueLabel(day)}</span>
                  <span className="text-fg-muted tabular-nums">{fmtMinutes(sumMinutes(list))}</span>
                </h3>
                <ul>
                  {list.map((e) => {
                    const ref = refName(e);
                    return (
                      <li key={e.id} className="border-b border-line last:border-b-0">
                        <button onClick={() => onOpen(e)} className="flex w-full items-center gap-4 rounded-sm py-3.5 text-left">
                          <span className="min-w-0 flex-1">
                            <span className="block text-base leading-snug text-fg">{e.description || "Sem descrição"}</span>
                            <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-fg-muted">
                              <span>{CATEGORY_LABEL[e.category]}</span>
                              <span className="text-fg-subtle">{SOURCE_LABEL[e.source]}</span>
                              {ref && <span className="truncate">{ref}</span>}
                            </span>
                          </span>
                          <span className="text-base font-semibold text-fg tabular-nums">{fmtMinutes(e.minutes)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

function TeamView({ entries, period }: { entries: TimeEntry[]; period: Period }) {
  const total = sumMinutes(entries);
  const people = PEOPLE.map((p) => {
    const list = entries.filter((e) => e.person === p.id);
    return { ...p, min: sumMinutes(list), count: list.length };
  });
  const max = Math.max(1, ...people.map((p) => p.min));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
      <dl className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Tile strong label={`Equipe ${PERIOD_TEXT[period]}`} value={fmtTotal(total)} hint={`${entries.length} ${entries.length === 1 ? "registro" : "registros"}`} />
        <div className="grid grid-cols-2 gap-3">
          {people.map((p) => (
            <div key={p.id} className="rounded-card bg-raised p-4 shadow-card ring-1 ring-line ring-inset">
              <dt className="flex items-center gap-2.5">
                <Avatar id={p.id} className="size-8 text-xs" />
                <span className="font-semibold text-fg">{p.short}</span>
              </dt>
              <dd className="mt-3 text-[22px] leading-tight font-semibold tracking-[-0.02em] tabular-nums">{fmtTotal(p.min)}</dd>
              <dd className="mt-2 h-1.5 overflow-hidden rounded-pill bg-surface-2" aria-hidden>
                <span className="block h-full rounded-pill bg-lime" style={{ width: `${(p.min / max) * 100}%` }} />
              </dd>
              <dd className="mt-1.5 text-[13px] text-fg-subtle">
                {p.count} {p.count === 1 ? "registro" : "registros"}
              </dd>
            </div>
          ))}
        </div>
      </dl>
      {entries.length === 0 ? <EmptyState>Ninguém registrou horas {PERIOD_TEXT[period]}.</EmptyState> : <CategoryBars entries={entries} />}
    </div>
  );
}

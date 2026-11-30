"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ArrowUp, Play, Plus, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useData } from "@/lib/store";
import { newId, todayISO } from "@/lib/dates";
import {
  CATEGORY_LABEL,
  QUICK_DURATIONS,
  TIME_CATEGORIES,
  categoryForTask,
  fmtElapsed,
  fmtMinutes,
  parseDuration,
  refForTask,
  useNow,
  useTimer,
} from "@/lib/hours";
import type { Task, TimeCategory, TimeEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActionButton, Field, QuietButton, SecondaryButton, inputClass } from "./ui-bits";
import { LSelect, DateField } from "@/components/lumora-fields";

const DURATION_HINT = "Escreva o tempo como 1h30, 45min ou 9h-10h30.";

// ---------- Janelinha ao concluir tarefa ----------
// Fica montada uma vez no AppShell: a linha da tarefa some da lista ao concluir, então a pergunta não pode morar nela.

let pendingTask: Task | null = null;
const listeners = new Set<() => void>();

/** Chamado por TaskRow ao concluir: abre a pergunta "Quanto tempo você levou?". */
export function askTaskTime(task: Task) {
  pendingTask = task;
  listeners.forEach((l) => l());
}

function usePendingTask() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => pendingTask,
    () => null,
  );
}

function closePrompt() {
  pendingTask = null;
  listeners.forEach((l) => l());
}

export function TaskTimePrompt() {
  const task = usePendingTask();
  const { insert, remove, me } = useData();
  const [other, setOther] = useState("");
  const [showOther, setShowOther] = useState(false);

  useEffect(() => {
    setOther("");
    setShowOther(false);
  }, [task?.id]);

  function save(minutes: number) {
    if (!task || !me) return;
    const id = newId("h");
    insert("time_entries", {
      id,
      person: me,
      day: todayISO(),
      minutes,
      description: task.title,
      category: categoryForTask(task),
      source: "tarefa",
      task_id: task.id,
      ...refForTask(task),
      created_at: new Date().toISOString(),
    });
    toast.success(`Tarefa concluída, ${fmtMinutes(minutes)} registrados`, {
      description: task.title,
      action: { label: "Desfazer horas", onClick: () => remove("time_entries", id) },
    });
    closePrompt();
  }

  function skip() {
    if (task) toast.success("Tarefa concluída", { description: task.title, duration: 2500 });
    closePrompt();
  }

  function saveOther(e?: React.FormEvent) {
    e?.preventDefault();
    const min = parseDuration(other);
    if (!min) return toast.error(DURATION_HINT);
    save(min);
  }

  return (
    <Dialog open={task !== null} onOpenChange={(o) => !o && skip()}>
      <DialogContent className="rounded-panel bg-surface p-7 sm:max-w-md">
        <DialogHeader>
          <p className="kicker">Horas</p>
          <DialogTitle className="mt-2 text-[26px] leading-tight font-semibold tracking-[-0.03em] text-fg">Quanto tempo você levou?</DialogTitle>
          <DialogDescription className="line-clamp-2 text-[15px] text-fg-muted">{task?.title}</DialogDescription>
        </DialogHeader>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {QUICK_DURATIONS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => save(m)}
              className="min-h-12 rounded-pill text-[15px] font-semibold text-fg ring-1 ring-line-strong ring-inset transition-colors hover:bg-lime/12 hover:ring-2 hover:ring-lime-deep"
            >
              {fmtMinutes(m)}
            </button>
          ))}
        </div>
        {showOther ? (
          <form onSubmit={saveOther} className="mt-1 flex gap-2">
            <input
              autoFocus
              value={other}
              onChange={(e) => setOther(e.target.value)}
              aria-label="Tempo"
              placeholder="Ex.: 1h30 ou 45min"
              className={cn(inputClass, "min-w-0 flex-1")}
            />
            <ActionButton type="submit">Salvar</ActionButton>
          </form>
        ) : (
          <SecondaryButton type="button" onClick={() => setShowOther(true)} className="mt-1">
            Outro tempo
          </SecondaryButton>
        )}
        <div className="mt-1 flex justify-end">
          <QuietButton type="button" onClick={skip}>
            Pular
          </QuietButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Peças dos formulários ----------

export function CategoryPicker({ value, onChange }: { value: TimeCategory; onChange: (v: TimeCategory) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Categoria">
      {TIME_CATEGORIES.map((c) => {
        const on = value === c.id;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(c.id)}
            className={cn(
              "min-h-11 rounded-pill px-4 text-[15px] transition-colors md:min-h-9",
              on ? "bg-lime/12 font-semibold text-fg ring-2 ring-lime-deep ring-inset" : "text-fg-muted ring-1 ring-line-strong ring-inset hover:text-fg",
            )}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );
}

type RefValue = Pick<TimeEntry, "ref_type" | "ref_id">;

function encodeRef(r: RefValue) {
  return r.ref_type && r.ref_id ? `${r.ref_type}:${r.ref_id}` : "";
}

function decodeRef(v: string): RefValue {
  const [t, ...rest] = v.split(":");
  if (!v || (t !== "lead" && t !== "client" && t !== "project")) return { ref_type: null, ref_id: null };
  return { ref_type: t, ref_id: rest.join(":") };
}

/** Cliente, projeto ou lead (opcional): para saber depois quanto tempo cada um consome. */
export function RefSelect({ value, onChange, className }: { value: RefValue; onChange: (v: RefValue) => void; className?: string }) {
  const { db } = useData();
  const clients = useMemo(() => db.clients.filter((c) => c.status !== "encerrado").sort((a, b) => a.name.localeCompare(b.name)), [db.clients]);
  const projects = useMemo(() => db.projects.filter((p) => p.status !== "concluido").sort((a, b) => a.name.localeCompare(b.name)), [db.projects]);
  const leads = useMemo(() => db.leads.filter((l) => l.stage !== "perdido" && l.stage !== "fechado").sort((a, b) => a.name.localeCompare(b.name)), [db.leads]);
  const current = encodeRef(value);
  return (
    <LSelect aria-label="Cliente, projeto ou lead" value={current} onChange={(e) => onChange(decodeRef(e.target.value))} className={cn(inputClass, "field", className)}>
      <option value="">Sem cliente ou projeto</option>
      {clients.length > 0 && (
        <optgroup label="Clientes">
          {clients.map((c) => (
            <option key={c.id} value={`client:${c.id}`}>
              {c.name}
            </option>
          ))}
        </optgroup>
      )}
      {projects.length > 0 && (
        <optgroup label="Projetos">
          {projects.map((p) => (
            <option key={p.id} value={`project:${p.id}`}>
              {p.name}
            </option>
          ))}
        </optgroup>
      )}
      {leads.length > 0 && (
        <optgroup label="Leads">
          {leads.map((l) => (
            <option key={l.id} value={`lead:${l.id}`}>
              {l.name}
            </option>
          ))}
        </optgroup>
      )}
    </LSelect>
  );
}

/** Nome do cliente/projeto/lead ligado ao registro. */
export function useTimeRefName() {
  const { db } = useData();
  return (e: RefValue) => {
    if (!e.ref_type || !e.ref_id) return null;
    const list = e.ref_type === "client" ? db.clients : e.ref_type === "project" ? db.projects : db.leads;
    return (list as Array<{ id: string; name: string }>).find((r) => r.id === e.ref_id)?.name ?? null;
  };
}

// ---------- Lançamento manual ----------

type Draft = { description: string; duration: string; day: string; category: TimeCategory } & RefValue;

function emptyDraft(): Draft {
  return { description: "", duration: "", day: todayISO(), category: "operacional", ref_type: null, ref_id: null };
}

/** Campo rápido no estilo do "Qual é a próxima ação?": descrição + tempo; data, categoria e cliente aparecem ao focar. */
export function EntryComposer() {
  const { insert, me } = useData();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [expanded, setExpanded] = useState(false);

  function add() {
    if (!me) return;
    const description = draft.description.trim();
    if (!description) return toast.error("Escreva o que você fez.");
    const minutes = parseDuration(draft.duration);
    if (!minutes) return toast.error(DURATION_HINT);
    insert("time_entries", {
      id: newId("h"),
      person: me,
      day: draft.day || todayISO(),
      minutes,
      description,
      category: draft.category,
      source: "manual",
      task_id: null,
      ref_type: draft.ref_type,
      ref_id: draft.ref_id,
      created_at: new Date().toISOString(),
    });
    toast.success(`${fmtMinutes(minutes)} registrados`, { description, duration: 2500 });
    setDraft({ ...emptyDraft(), category: draft.category });
    setExpanded(false);
  }

  function onEnter(e: React.KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      add();
    }
  }

  return (
    <div className="rounded-card bg-raised p-2 shadow-card ring-1 ring-line ring-inset focus-within:ring-2 focus-within:ring-focus">
      <div className="flex items-center gap-2">
        <Plus className="ml-3 size-5 shrink-0 text-fg-subtle" aria-hidden />
        <input
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          onFocus={() => setExpanded(true)}
          onKeyDown={onEnter}
          aria-label="O que você fez"
          placeholder="O que você fez? Ex.: Reunião de alinhamento"
          className="min-h-12 min-w-0 flex-1 bg-transparent px-1 text-base text-fg outline-none placeholder:text-fg-subtle focus-visible:outline-none"
        />
        <input
          value={draft.duration}
          onChange={(e) => setDraft({ ...draft, duration: e.target.value })}
          onFocus={() => setExpanded(true)}
          onKeyDown={onEnter}
          aria-label="Tempo gasto"
          placeholder="1h30"
          className="min-h-11 w-20 shrink-0 rounded-pill bg-surface-2 px-3 text-center text-base text-fg tabular-nums outline-none placeholder:text-fg-subtle focus-visible:ring-2 focus-visible:ring-focus sm:w-28"
        />
        <button
          onClick={add}
          disabled={!draft.description.trim() || !draft.duration.trim()}
          aria-label="Registrar horas"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-action text-on-action transition-opacity disabled:opacity-30"
        >
          <ArrowUp className="size-5" strokeWidth={2.4} aria-hidden />
        </button>
      </div>
      {expanded && (
        <div className="grid gap-3 border-t border-line px-2 pt-3 pb-1.5">
          <p className="text-[13px] text-fg-muted">Tempo: 1h30, 45min, 2h ou um intervalo como 9h-10h30.</p>
          <CategoryPicker value={draft.category} onChange={(category) => setDraft({ ...draft, category })} />
          <div className="flex flex-wrap gap-2">
            <DateField
              aria-label="Dia"
              value={draft.day}
              max={todayISO()}
              onChange={(e) => setDraft({ ...draft, day: e.target.value })}
              className="min-h-11 rounded-pill bg-transparent px-4 text-[15px] text-fg ring-1 ring-line-strong ring-inset outline-none focus-visible:ring-2 focus-visible:ring-focus md:min-h-9"
            />
            <RefSelect
              value={draft}
              onChange={(r) => setDraft({ ...draft, ...r })}
              className="min-h-11 w-auto min-w-0 flex-1 rounded-pill py-0 text-[15px] md:min-h-9"
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Cronômetro livre ----------

export function TimerCard() {
  const { insert, remove, me } = useData();
  const { timer, start, clear } = useTimer();
  const now = useNow(timer !== null);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TimeCategory>("operacional");

  function stop() {
    if (!timer || !me) return;
    const minutes = Math.min(1440, Math.max(1, Math.round((Date.now() - timer.start) / 60000)));
    const desc = timer.description.trim() || "Atividade avulsa";
    const id = newId("h");
    insert("time_entries", {
      id,
      person: me,
      day: todayISO(new Date(timer.start)),
      minutes,
      description: desc,
      category: timer.category,
      source: "cronometro",
      task_id: null,
      ref_type: null,
      ref_id: null,
      created_at: new Date().toISOString(),
    });
    clear();
    setDescription("");
    toast.success(`${fmtMinutes(minutes)} registrados`, { description: desc, action: { label: "Desfazer", onClick: () => remove("time_entries", id) } });
  }

  if (timer) {
    return (
      <section aria-label="Cronômetro" className="on-ink rounded-panel bg-ink px-6 py-7 text-on-ink md:px-10">
        <p className="kicker">Contando agora</p>
        <p className="mt-4 text-[clamp(44px,6vw,72px)] leading-none font-medium tracking-[-0.03em] text-lime-glow tabular-nums" aria-live="off">
          {fmtElapsed(now - timer.start)}
        </p>
        <p className="mt-3 text-[17px] text-on-ink">
          {timer.description.trim() || "Atividade avulsa"}
          <span className="text-fog">, {CATEGORY_LABEL[timer.category]}</span>
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button onClick={stop} className="inline-flex min-h-[50px] items-center gap-3 rounded-pill bg-white py-0 pr-2.5 pl-6 text-[15px] font-semibold text-ink active:scale-[0.98]">
            Parar e registrar
            <span className="grid size-[30px] place-items-center rounded-full bg-lime text-navy">
              <Square className="size-3.5 fill-current" aria-hidden />
            </span>
          </button>
          <button
            onClick={() => {
              clear();
              toast("Contagem descartada");
            }}
            className="min-h-11 rounded-pill px-4 text-[15px] text-fog ring-1 ring-white/15 ring-inset hover:text-on-ink"
          >
            Descartar
          </button>
        </div>
      </section>
    );
  }

  return (
    <section aria-label="Cronômetro" className="rounded-card bg-raised p-4 shadow-card ring-1 ring-line ring-inset md:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") start(description, category);
          }}
          aria-label="O que você vai fazer agora"
          placeholder="O que você vai fazer agora?"
          className={cn(inputClass, "min-w-0 flex-1 basis-60")}
        />
        <ActionButton onClick={() => start(description, category)} icon={<Play className="size-3.5 fill-current" aria-hidden />}>
          Iniciar contagem
        </ActionButton>
      </div>
      <div className="mt-3">
        <CategoryPicker value={category} onChange={setCategory} />
      </div>
    </section>
  );
}

// ---------- Editar um registro ----------

export function EntryDialog({ entry, onClose }: { entry: TimeEntry | null; onClose: () => void }) {
  const { update, remove } = useData();
  const [draft, setDraft] = useState<Draft>(emptyDraft);

  useEffect(() => {
    if (entry)
      setDraft({ description: entry.description, duration: fmtMinutes(entry.minutes).replace(" min", "min"), day: entry.day, category: entry.category, ref_type: entry.ref_type, ref_id: entry.ref_id });
  }, [entry]);

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!entry) return;
    const minutes = parseDuration(draft.duration);
    if (!minutes) return toast.error(DURATION_HINT);
    update("time_entries", entry.id, {
      description: draft.description.trim() || entry.description,
      minutes,
      day: draft.day || entry.day,
      category: draft.category,
      ref_type: draft.ref_type,
      ref_id: draft.ref_id,
    });
    toast.success("Registro salvo");
    onClose();
  }

  function destroy() {
    if (!entry) return;
    remove("time_entries", entry.id);
    toast("Registro excluído", { description: entry.description });
    onClose();
  }

  return (
    <Dialog open={entry !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-panel bg-surface p-7 sm:max-w-lg">
        <DialogHeader>
          <p className="kicker">Horas</p>
          <DialogTitle className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-fg">Registro de horas</DialogTitle>
          <DialogDescription className="text-[15px] text-fg-muted">Corrija o tempo, o dia ou a categoria.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="mt-2 grid gap-5">
          <Field label="O que foi feito">
            <input className={inputClass} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tempo">
              <input className={inputClass} value={draft.duration} placeholder="1h30" onChange={(e) => setDraft({ ...draft, duration: e.target.value })} />
            </Field>
            <Field label="Dia">
              <DateField className={inputClass} value={draft.day} onChange={(e) => setDraft({ ...draft, day: e.target.value })} />
            </Field>
          </div>
          <div>
            <span className="mb-2 block text-[15px] text-fg-muted">Categoria</span>
            <CategoryPicker value={draft.category} onChange={(category) => setDraft({ ...draft, category })} />
          </div>
          <Field label="Cliente, projeto ou lead (opcional)">
            <RefSelect value={draft} onChange={(r) => setDraft({ ...draft, ...r })} />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <QuietButton type="button" onClick={destroy} className="text-danger hover:text-danger">
              <Trash2 className="size-4" aria-hidden /> Excluir
            </QuietButton>
            <ActionButton type="submit">Salvar registro</ActionButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

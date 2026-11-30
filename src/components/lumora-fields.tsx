"use client";

/**
 * Campos no visual da Lumora, no lugar dos controles do navegador:
 * - LSelect: troca <select> (mesmas props: value, onChange(e.target.value), <option>, <optgroup>).
 * - SuggestInput: troca <input list> + <datalist> (sugestões enquanto digita).
 * - DateField: troca <input type="date"> (calendário próprio, valor AAAA-MM-DD).
 * - TimeField: troca <input type="time"> (digita "1830", "18h30" ou escolhe na lista; valor HH:MM).
 * Campos obrigatórios usam um input escondido (data-proxy) para o aviso de form-hints.ts.
 */
import { Children, Fragment, isValidElement, useId, useMemo, useState, type ReactNode } from "react";
import { Select } from "@base-ui/react/select";
import { Popover } from "@base-ui/react/popover";
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type ValueEvent = { target: { value: string } };
const ev = (value: string): ValueEvent => ({ target: { value } });

const POPUP =
  "rounded-card bg-raised p-1.5 text-fg shadow-[0_22px_60px_-18px_rgba(7,14,24,0.55)] ring-1 ring-line-strong ring-inset outline-none origin-[var(--transform-origin)] transition-[opacity,scale] duration-150 data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0";
const ITEM = "flex min-h-10 cursor-default items-center gap-2 rounded-field px-3 py-2 text-[15px] text-fg outline-none select-none data-highlighted:bg-surface-2";

function clearInvalid(id: string) {
  document.getElementById(id)?.removeAttribute("aria-invalid");
}

/** Input escondido que carrega o "required" do campo para a validação do formulário. */
function RequiredProxy({ value, target }: { value: string; target: string }) {
  return <input tabIndex={-1} aria-hidden required value={value} onChange={() => {}} data-proxy={target} className="sr-only" />;
}

/* ---------- LSelect ---------- */

type Opt = { value: string; label: string; group?: string };

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function parseOptions(children: ReactNode) {
  const out: Opt[] = [];
  const walk = (node: ReactNode, group?: string) =>
    Children.forEach(node, (c) => {
      if (!isValidElement<{ children?: ReactNode; value?: string | number; label?: string }>(c)) return;
      if (c.type === Fragment) return walk(c.props.children, group);
      if (c.type === "optgroup") return walk(c.props.children, c.props.label);
      if (c.type === "option") {
        const label = textOf(c.props.children);
        out.push({ value: c.props.value == null ? label : String(c.props.value), label, group });
      }
    });
  walk(children);
  return out;
}

export function LSelect({
  value,
  onChange,
  children,
  className,
  disabled,
  required,
  id,
  "aria-label": ariaLabel,
}: {
  value?: string | number | null;
  onChange?: (e: ValueEvent) => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  "aria-label"?: string;
}) {
  const auto = useId();
  const triggerId = id ?? `lsel-${auto}`;
  const opts = parseOptions(children);
  const v = value == null ? "" : String(value);
  const groups = [...new Set(opts.map((o) => o.group))];

  return (
    <>
      <Select.Root
        items={opts.map((o) => ({ value: o.value, label: o.label }))}
        value={v}
        disabled={disabled}
        onValueChange={(nv) => {
          clearInvalid(triggerId);
          onChange?.(ev(nv == null ? "" : String(nv)));
        }}
      >
        <Select.Trigger id={triggerId} aria-label={ariaLabel} className={cn("flex items-center justify-between gap-2 text-left disabled:opacity-50", className)}>
          <Select.Value className={cn("min-w-0 flex-1 truncate", v === "" && "text-fg-muted")} />
          <Select.Icon render={<ChevronDown className="size-4 shrink-0 text-fg-subtle" aria-hidden />} />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-[70] outline-none">
            <Select.Popup className={cn(POPUP, "max-h-[min(380px,var(--available-height))] min-w-[var(--anchor-width)] overflow-y-auto")}>
              <Select.List>
                {groups.map((g) => {
                  const items = opts
                    .filter((o) => o.group === g)
                    .map((o) => (
                      <Select.Item key={`${g}-${o.value}`} value={o.value} className={cn(ITEM, "data-selected:font-semibold")}>
                        <Select.ItemText className="min-w-0 flex-1">{o.label}</Select.ItemText>
                        <Select.ItemIndicator className="shrink-0 text-accent-text">
                          <Check className="size-4" strokeWidth={2.6} aria-hidden />
                        </Select.ItemIndicator>
                      </Select.Item>
                    ));
                  return g ? (
                    <Select.Group key={g} className="pt-1">
                      <Select.GroupLabel className="px-3 pt-2 pb-1 text-[12px] font-semibold tracking-[0.06em] text-fg-subtle uppercase">{g}</Select.GroupLabel>
                      {items}
                    </Select.Group>
                  ) : (
                    <Fragment key="_">{items}</Fragment>
                  );
                })}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
      {required && <RequiredProxy value={v} target={triggerId} />}
    </>
  );
}

/* ---------- SuggestInput ---------- */

export function SuggestInput({
  options,
  value,
  onChange,
  onBlur,
  className,
  ...rest
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "list"> & {
  options: string[];
  value: string;
  onChange: (e: ValueEvent) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = value.trim().toLowerCase();
  const exact = options.some((o) => o.toLowerCase() === q);
  const list = (q && !exact ? options.filter((o) => o.toLowerCase().includes(q)) : options).slice(0, 60);
  const show = open && list.length > 0;

  const pick = (o: string) => {
    onChange(ev(o));
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="relative">
      <input
        {...rest}
        value={value}
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        className={className}
        onChange={(e) => {
          onChange(ev(e.target.value));
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={(e) => {
          setOpen(false);
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(list.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === "Enter" && show && active >= 0) {
            e.preventDefault();
            pick(list[active]);
          } else if (e.key === "Escape" && show) {
            // Fecha só a lista, sem fechar a ficha ou a janela em volta.
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {show && (
        <ul id={listId} role="listbox" className={cn(POPUP, "absolute top-full right-0 left-0 z-[70] mt-1.5 max-h-64 overflow-y-auto")}>
          {list.map((o, i) => (
            <li
              key={o}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(ITEM, i === active && "bg-surface-2", o.toLowerCase() === q && "font-semibold")}
            >
              <span className="min-w-0 flex-1 truncate">{o}</span>
              {o.toLowerCase() === q && <Check className="size-4 shrink-0 text-accent-text" strokeWidth={2.6} aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- DateField ---------- */

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const WEEK = ["S", "T", "Q", "Q", "S", "S", "D"];
const WEEK_FULL = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const SHORT_WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const todayIso = () => {
  const t = new Date();
  return iso(t.getFullYear(), t.getMonth(), t.getDate());
};
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m: m - 1, d };
};

export function formatDate(value: string, weekday = true) {
  if (!value) return "";
  const { y, m, d } = parse(value);
  const wd = new Date(y, m, d).getDay();
  const date = `${String(d).padStart(2, "0")}/${String(m + 1).padStart(2, "0")}/${y}`;
  return weekday ? `${SHORT_WD[wd]}, ${date}` : date;
}

export function DateField({
  value,
  onChange,
  className,
  required,
  min,
  max,
  placeholder = "Escolher data",
  autoFocus,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (e: ValueEvent) => void;
  className?: string;
  required?: boolean;
  min?: string;
  max?: string;
  placeholder?: string;
  autoFocus?: boolean;
  "aria-label"?: string;
}) {
  const auto = useId();
  const triggerId = `ldate-${auto}`;
  const [open, setOpen] = useState(false);
  const start = value ? parse(value) : parse(todayIso());
  const [view, setView] = useState({ y: start.y, m: start.m });
  const today = todayIso();

  const cells = useMemo(() => {
    const first = (new Date(view.y, view.m, 1).getDay() + 6) % 7; // segunda = 0
    return Array.from({ length: 42 }, (_, i) => {
      const dt = new Date(view.y, view.m, 1 - first + i);
      return { iso: iso(dt.getFullYear(), dt.getMonth(), dt.getDate()), day: dt.getDate(), out: dt.getMonth() !== view.m };
    });
  }, [view]);

  const choose = (v: string) => {
    clearInvalid(triggerId);
    onChange(ev(v));
    setOpen(false);
  };
  const move = (n: number) => setView((v) => ({ y: v.y + Math.floor((v.m + n) / 12), m: (((v.m + n) % 12) + 12) % 12 }));
  const blocked = (d: string) => (min && d < min) || (max && d > max);

  return (
    <>
      <Popover.Root
        open={open}
        onOpenChange={(o) => {
          if (o) {
            const s = value ? parse(value) : parse(todayIso());
            setView({ y: s.y, m: s.m });
          }
          setOpen(o);
        }}
      >
        <Popover.Trigger id={triggerId} aria-label={ariaLabel ? `${ariaLabel}${value ? `: ${formatDate(value)}` : ""}` : undefined} title={value ? formatDate(value) : undefined} autoFocus={autoFocus} className={cn("flex items-center justify-between gap-2 text-left", className)}>
          <span className={cn("min-w-0 flex-1 truncate", !value && "text-fg-muted")}>{value ? formatDate(value, false) : placeholder}</span>
          <CalendarDays className="size-4 shrink-0 text-fg-subtle" aria-hidden />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={6} align="start" className="z-[70]">
            <Popover.Popup className={cn(POPUP, "w-[300px] p-3")}>
              <div className="flex items-center justify-between gap-2 px-1 pb-2">
                <button type="button" onClick={() => move(-1)} aria-label="Mês anterior" className="grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2 hover:text-fg">
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <p className="text-[15px] font-semibold first-letter:uppercase" aria-live="polite">
                  {MONTHS[view.m]} {view.y}
                </p>
                <button type="button" onClick={() => move(1)} aria-label="Próximo mês" className="grid size-9 place-items-center rounded-full text-fg-muted hover:bg-surface-2 hover:text-fg">
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-0.5 text-center" role="grid">
                {WEEK.map((w, i) => (
                  <span key={i} className="pb-1 text-[12px] font-semibold text-fg-subtle" title={WEEK_FULL[i]} aria-hidden>
                    {w}
                  </span>
                ))}
                {cells.map((c) => {
                  const sel = c.iso === value;
                  const off = Boolean(blocked(c.iso));
                  return (
                    <button
                      key={c.iso}
                      type="button"
                      disabled={off}
                      onClick={() => choose(c.iso)}
                      aria-label={formatDate(c.iso)}
                      aria-pressed={sel}
                      className={cn(
                        "grid h-9 place-items-center rounded-field text-[14px] tabular-nums transition-colors hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-30",
                        c.out ? "text-fg-subtle" : "text-fg",
                        c.iso === today && !sel && "font-semibold text-accent-text ring-1 ring-lime-deep ring-inset",
                        sel && "bg-lime font-semibold text-navy hover:bg-lime",
                      )}
                    >
                      {c.day}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
                <button type="button" disabled={Boolean(blocked(today))} onClick={() => choose(today)} className="min-h-9 rounded-pill px-3 text-[14px] font-semibold text-fg hover:bg-surface-2 disabled:opacity-40">
                  Hoje
                </button>
                {!required && value && (
                  <button type="button" onClick={() => choose("")} className="min-h-9 rounded-pill px-3 text-[14px] font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
                    Limpar
                  </button>
                )}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {required && <RequiredProxy value={value} target={triggerId} />}
    </>
  );
}

/* ---------- TimeField ---------- */

const TIMES = Array.from({ length: 33 }, (_, i) => {
  const mins = 6 * 60 + i * 30;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
});

/** "1830", "18h30", "9", "9:5" → "18:30", "09:00", "09:05". Inválido → "". */
export function normalizeTime(s: string) {
  const t = s.trim();
  if (!t) return "";
  let h: number;
  let mm: number;
  const sep = t.match(/^(\d{1,2})\s*[:hH.]\s*(\d{0,2})$/);
  if (sep) {
    h = Number(sep[1]);
    mm = Number(sep[2] || 0);
  } else {
    const d = t.replace(/\D/g, "");
    if (!d || d.length > 4) return "";
    h = Number(d.length <= 2 ? d : d.slice(0, d.length - 2));
    mm = d.length <= 2 ? 0 : Number(d.slice(-2));
  }
  if (h > 23 || mm > 59) return "";
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function TimeField({ value, onChange, className, "aria-label": ariaLabel }: { value: string; onChange: (e: ValueEvent) => void; className?: string; "aria-label"?: string }) {
  const [text, setText] = useState(value);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(value);
  }
  return (
    <SuggestInput
      aria-label={ariaLabel}
      options={TIMES}
      value={text}
      inputMode="numeric"
      placeholder="--:--"
      className={className}
      onChange={(e) => {
        setText(e.target.value);
        if (TIMES.includes(e.target.value) || e.target.value === "") onChange(ev(e.target.value));
      }}
      onBlur={() => {
        const n = normalizeTime(text);
        setText(n);
        if (n !== value) onChange(ev(n));
      }}
    />
  );
}

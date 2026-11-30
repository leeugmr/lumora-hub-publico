/* eslint-disable @next/next/no-img-element */
import { PERSON } from "@/lib/people";
import type { Front, PersonId } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Logo pronto do Lumora Hub (rebranding de 2026-11-27: módulo lima com trilhas de circuito). Nunca recriar o logo em texto. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center", className)}>
      <img src="/brand/lumora-hub-logo-white.svg" alt="Lumora Hub" className="h-6 w-auto md:h-7" />
    </span>
  );
}

const MODULE_PATH = "M5 0H51C78.25 0 100 22 100 49.25V95.5Q100 100 95.5 100H29.25C13 100 0 87.25 0 70.75V5Q0 0 5 0Z";

/**
 * Carregando: o símbolo do Hub montado em loop. As trilhas se desenham saindo do módulo, os nós
 * acendem e o módulo brilha. Mesma geometria de `public/brand/lumora-hub-logo-white.svg`.
 * Com movimento reduzido, fica parado (só o módulo pulsa de leve na opacidade).
 */
export function HubLoader({ className, label }: { className?: string; label?: string }) {
  return (
    <svg
      viewBox="-2 -2 104 104"
      className={cn("hub-loader", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path className="hl-mod" fill="#B0F500" transform="translate(42 42) scale(.58)" d={MODULE_PATH} />
      <g fill="none" stroke="#B0F500" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round">
        <path className="hl-trace" pathLength={1} d="M56 42V30L40 14" />
        <path className="hl-trace hl-2" pathLength={1} d="M42 60H28L12 44" />
      </g>
      <circle className="hl-node" cx={34} cy={9} r={9} fill="#B0F500" />
      <circle className="hl-node hl-2" cx={9} cy={38} r={9} fill="#B0F500" />
    </svg>
  );
}

const SYMBOLS: Partial<Record<Front, { paper: string; dark: string }>> = {
  Software: { paper: "/brand/lumora-simbolo.svg", dark: "/brand/lumora-simbolo.svg" },
  Studio: { paper: "/brand/studio-symbol.svg", dark: "/brand/studio-symbol-light.svg" },
};

/** Símbolo da frente ao lado do nome. Arquivos prontos: troca o arquivo conforme o fundo, nunca a cor. */
export function FrontSymbol({ front, className, onInk = false }: { front: Front; className?: string; onInk?: boolean }) {
  const s = SYMBOLS[front];
  if (!s) return <span aria-hidden className={cn("module inline-block size-3 bg-lime-deep", className)} />;
  if (onInk) return <img src={s.dark} alt="" aria-hidden className={cn("size-4 object-contain", className)} />;
  return (
    <picture className="contents">
      <source srcSet={s.dark} media="(prefers-color-scheme: dark)" />
      <img src={s.paper} alt="" aria-hidden className={cn("size-4 object-contain", className)} />
    </picture>
  );
}

export function Avatar({ id, className }: { id: PersonId; className?: string }) {
  return (
    <span
      aria-hidden
      title={PERSON[id].short}
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full bg-navy font-semibold text-on-ink dark:bg-on-ink dark:text-ink",
        className,
      )}
    >
      {PERSON[id].short.slice(0, 2)}
    </span>
  );
}

export function Avatars({ ids, className }: { ids: PersonId[]; className?: string }) {
  if (ids.length === 0) return <span className="text-[13px] text-fg-subtle">Sem dono</span>;
  return (
    <span className="inline-flex -space-x-1.5" aria-label={`Responsáveis: ${ids.map((i) => PERSON[i].short).join(", ")}`}>
      {ids.map((id) => (
        <Avatar key={id} id={id} className={cn("size-7 text-[11px] ring-2 ring-raised", className)} />
      ))}
    </span>
  );
}

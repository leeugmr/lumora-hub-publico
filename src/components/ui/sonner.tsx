"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import { Check, Info, TriangleAlert, X } from "lucide-react";
import { HubLoader } from "@/components/brand";

/**
 * Avisos no visual da Lumora: cartão escuro (ink) nos dois temas, ícone no módulo
 * (lima = deu certo, coral = erro, âmbar = atenção), ação em cápsula lima.
 */
const icon = (cls: string, node: React.ReactNode) => <span className={`module grid size-7 place-items-center ${cls}`}>{node}</span>;

export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="bottom-right"
      closeButton
      gap={10}
      icons={{
        success: icon("bg-lime text-navy", <Check className="size-4" strokeWidth={3} aria-hidden />),
        error: icon("bg-[#ff8f7d] text-ink", <X className="size-4" strokeWidth={3} aria-hidden />),
        warning: icon("bg-[#f3c969] text-ink", <TriangleAlert className="size-4" strokeWidth={2.6} aria-hidden />),
        info: icon("bg-white/12 text-on-ink", <Info className="size-4" strokeWidth={2.4} aria-hidden />),
        loading: icon("bg-white/12", <HubLoader className="size-[18px]" />),
        close: <X className="size-4" aria-hidden />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group relative flex w-[min(380px,calc(100vw-32px))] items-start gap-3 rounded-card bg-ink py-3.5 pr-11 pl-3.5 font-sans text-on-ink shadow-[0_18px_50px_-12px_rgba(7,14,24,0.6)] ring-1 ring-white/12 ring-inset",
          icon: "mt-px flex shrink-0",
          content: "min-w-0 flex-1 self-center",
          title: "text-[15px] leading-snug font-semibold text-on-ink",
          description: "mt-0.5 text-[13px] leading-snug text-fog",
          actionButton:
            "shrink-0 self-center rounded-pill bg-lime px-3.5 py-2 text-[13px] font-semibold text-navy transition-colors hover:bg-lime-glow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime",
          cancelButton: "shrink-0 self-center rounded-pill px-3 py-2 text-[13px] font-semibold text-fog ring-1 ring-white/15 hover:text-on-ink",
          closeButton:
            "absolute top-2.5 right-2.5 grid size-7 place-items-center rounded-full text-fog transition-colors hover:bg-white/10 hover:text-on-ink focus-visible:outline-2 focus-visible:outline-lime",
          error: "ring-[#ff8f7d]/45",
          warning: "ring-[#f3c969]/40",
        },
      }}
      {...props}
    />
  );
}

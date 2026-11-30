"use client";

import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ArrowRight, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { SecondaryButton } from "@/components/ui-bits";

/**
 * Confirmação no visual da Lumora, no lugar do confirm() do navegador.
 * Uso: `if (!(await confirmAction({ title: "Excluir o post?", tone: "danger" }))) return;`
 * A janela é montada uma vez (`ConfirmHost`, em providers.tsx).
 */
export type ConfirmOptions = {
  title: string;
  description?: string;
  /** Texto do botão principal. Padrão: "Confirmar" (ou "Excluir" no tom danger). */
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger = ação que apaga ou não tem volta. */
  tone?: "default" | "danger";
  kicker?: string;
};

type Request = ConfirmOptions & { resolve: (ok: boolean) => void };

let push: ((r: Request) => void) | null = null;

export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    // Sem a janela montada (não deve acontecer), cai no confirm do navegador.
    if (!push) return resolve(window.confirm(options.title));
    push({ ...options, resolve });
  });
}

export function ConfirmHost() {
  const [req, setReq] = useState<Request | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    push = (r) => {
      setReq((prev) => {
        prev?.resolve(false);
        return r;
      });
      setOpen(true);
    };
    return () => {
      push = null;
    };
  }, []);

  const finish = (ok: boolean) => {
    req?.resolve(ok);
    setReq((r) => (r ? { ...r, resolve: () => {} } : r));
    setOpen(false);
  };

  const danger = req?.tone === "danger";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => !o && finish(false)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-[60] bg-ink/45 backdrop-blur-[2px] transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <DialogPrimitive.Popup
          role="alertdialog"
          className="fixed top-1/2 left-1/2 z-[60] w-[min(440px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-panel bg-surface p-6 text-fg shadow-[0_30px_80px_-20px_rgba(7,14,24,0.6)] ring-1 ring-line ring-inset transition duration-150 outline-none data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0 md:p-7"
        >
          {req && (
            <>
              <p className={cn("kicker", danger && "text-danger")}>{req.kicker ?? (danger ? "Atenção" : "Confirmar")}</p>
              <DialogPrimitive.Title className="mt-3 text-[24px] leading-[1.15] font-semibold tracking-[-0.03em] text-fg">{req.title}</DialogPrimitive.Title>
              {req.description && <DialogPrimitive.Description className="mt-2 text-[15px] leading-relaxed text-fg-muted">{req.description}</DialogPrimitive.Description>}
              <div className="mt-7 flex flex-wrap items-center justify-end gap-3">
                <SecondaryButton type="button" onClick={() => finish(false)}>
                  {req.cancelLabel ?? "Cancelar"}
                </SecondaryButton>
                <button
                  type="button"
                  autoFocus
                  onClick={() => finish(true)}
                  className={cn(
                    "inline-flex min-h-[50px] items-center justify-center gap-3 rounded-pill py-0 pr-2.5 pl-6 text-[15px] font-semibold transition-transform active:scale-[0.98]",
                    danger ? "bg-danger text-surface" : "bg-action text-on-action shadow-cta",
                  )}
                >
                  {req.confirmLabel ?? (danger ? "Excluir" : "Confirmar")}
                  <span className={cn("grid size-[30px] place-items-center rounded-full", danger ? "bg-surface/20 text-surface" : "bg-lime text-navy")}>
                    {danger ? <Trash2 className="size-4" aria-hidden /> : <ArrowRight className="size-4" strokeWidth={2.4} aria-hidden />}
                  </span>
                </button>
              </div>
            </>
          )}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

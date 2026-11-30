"use client";

import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { ConfirmHost } from "@/components/confirm";
import { DataProvider } from "@/lib/store";
import { setupDevice } from "@/lib/device";
import { setupFormHints } from "@/lib/form-hints";
import { setupTooltips } from "@/lib/tooltips";

export function Providers({ children }: { children: React.ReactNode }) {
  // Service worker (avisos) e pedido de instalação do app.
  useEffect(() => setupDevice(), []);
  // Avisos da Lumora no lugar dos balões do navegador nos formulários.
  useEffect(() => setupFormHints(), []);
  // Dicas da Lumora no lugar do balão "title" do navegador.
  useEffect(() => setupTooltips(), []);

  return (
    <DataProvider>
      {children}
      <Toaster mobileOffset={{ bottom: 88 }} />
      <ConfirmHost />
    </DataProvider>
  );
}

import { toast } from "sonner";

/**
 * Troca os balões do navegador ("Preencha este campo") por um aviso da Lumora:
 * o campo ganha contorno coral (aria-invalid, ver globals.css) e recebe o foco.
 * Vale para todo formulário do HUB que usa required, type="url" etc.
 */
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function isField(el: EventTarget | null): el is Field {
  return el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;
}

function labelOf(el: Field) {
  const fromLabel = el.closest("label")?.querySelector("span")?.textContent?.trim();
  const raw = el.getAttribute("aria-label") || fromLabel || ("placeholder" in el ? el.placeholder : "") || "";
  return raw.replace(/\s*\(.*?\)\s*$/, "").trim();
}

function message(el: Field) {
  const name = labelOf(el);
  const v = el.validity;
  if (v.valueMissing) return { title: name ? `Falta preencher: ${name}` : "Falta preencher um campo obrigatório" };
  if (v.typeMismatch && el.type === "url") return { title: `Confira o link${name ? ` em ${name}` : ""}`, description: "Use o endereço completo, começando com https://" };
  if (v.typeMismatch && el.type === "email") return { title: "Confira o e-mail", description: "Use um e-mail completo, como nome@empresa.com" };
  return { title: name ? `Confira o campo ${name}` : "Confira o campo destacado", description: el.validationMessage || undefined };
}

/** Menus e calendários da Lumora (lumora-fields.tsx) validam por um input escondido: o destaque vai para o botão visível. */
function shown(el: Field): HTMLElement {
  const id = el.dataset.proxy;
  return (id && document.getElementById(id)) || el;
}

export function setupFormHints() {
  let pending: Field[] = [];
  let timer: number | undefined;

  const onInvalid = (e: Event) => {
    if (!isField(e.target)) return;
    e.preventDefault(); // esconde o balão do navegador
    shown(e.target).setAttribute("aria-invalid", "true");
    pending.push(e.target);
    window.clearTimeout(timer);
    // Um envio dispara "invalid" para cada campo: junta tudo num aviso só.
    timer = window.setTimeout(() => {
      const first = pending[0];
      const extra = pending.length - 1;
      pending = [];
      if (!first) return;
      shown(first).focus();
      const m = message(first);
      toast.warning(m.title, { id: "form-hint", description: m.description ?? (extra > 0 ? `E mais ${extra} ${extra === 1 ? "campo" : "campos"} em destaque.` : undefined) });
    }, 0);
  };

  const onEdit = (e: Event) => {
    if (isField(e.target) && e.target.getAttribute("aria-invalid") === "true" && e.target.validity.valid) e.target.removeAttribute("aria-invalid");
  };

  document.addEventListener("invalid", onInvalid, true);
  document.addEventListener("input", onEdit, true);
  document.addEventListener("change", onEdit, true);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("invalid", onInvalid, true);
    document.removeEventListener("input", onEdit, true);
    document.removeEventListener("change", onEdit, true);
  };
}

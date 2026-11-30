/**
 * Dicas flutuantes da Lumora no lugar do balão "title" do navegador.
 * Vale para qualquer elemento com title (ou data-tip): ao passar o mouse, o title
 * vira data-tip (o navegador não mostra mais o dele) e aparece a dica escura da marca.
 * Só no mouse; no toque não há hover.
 */
export function setupTooltips() {
  const tip = document.createElement("div");
  tip.className = "lumora-tip";
  tip.setAttribute("role", "tooltip");
  tip.id = "lumora-tip";
  document.body.appendChild(tip);

  let timer: number | undefined;
  let current: HTMLElement | null = null;

  const hide = () => {
    window.clearTimeout(timer);
    tip.removeAttribute("data-show");
    current?.removeAttribute("aria-describedby");
    current = null;
  };

  const place = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    let top = r.top - h - 8;
    if (top < 8) top = r.bottom + 8;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  };

  const onOver = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const el = (e.target as Element | null)?.closest?.<HTMLElement>("[title], [data-tip]");
    if (!el || el === current) return;
    const title = el.getAttribute("title");
    if (title !== null) {
      el.removeAttribute("title");
      if (title) {
        el.dataset.tip = title;
        if (!el.getAttribute("aria-label") && !el.textContent?.trim()) el.setAttribute("aria-label", title);
      }
    }
    const text = el.dataset.tip;
    hide();
    if (!text) return;
    current = el;
    timer = window.setTimeout(() => {
      if (current !== el || !el.isConnected) return;
      tip.textContent = text;
      tip.setAttribute("data-show", "");
      el.setAttribute("aria-describedby", tip.id);
      place(el);
    }, 350);
  };

  const onOut = (e: PointerEvent) => {
    if (current && !current.contains(e.relatedTarget as Node | null)) hide();
  };

  document.addEventListener("pointerover", onOver);
  document.addEventListener("pointerout", onOut);
  document.addEventListener("pointerdown", hide, true);
  document.addEventListener("keydown", hide, true);
  window.addEventListener("scroll", hide, true);
  return () => {
    hide();
    tip.remove();
    document.removeEventListener("pointerover", onOver);
    document.removeEventListener("pointerout", onOut);
    document.removeEventListener("pointerdown", hide, true);
    document.removeEventListener("keydown", hide, true);
    window.removeEventListener("scroll", hide, true);
  };
}

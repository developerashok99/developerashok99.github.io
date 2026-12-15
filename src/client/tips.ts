/**
 * The underlined words on Steps pages ([word](#tip "reason"), rendered by tipElement in markdown.ts).
 * Hover shows the reason on a mouse; a tap or Enter opens it and keeps it open until another tap, a tap
 * elsewhere or Escape. Listeners sit on the document once, so notes loaded later under a video work too.
 */
let ready = false;

/** keeps an open reason inside the screen: shifts it left when the word is near the right edge */
function place(tip: Element) {
  const body = tip.querySelector<HTMLElement>(".tip__body");
  if (!body) return;
  body.style.removeProperty("--tip-shift");
  requestAnimationFrame(() => {
    const r = body.getBoundingClientRect();
    if (!r.width) return;
    const over = r.right - (document.documentElement.clientWidth - 8);
    if (over > 0) body.style.setProperty("--tip-shift", `${-Math.min(over, Math.max(0, r.left - 8))}px`);
  });
}

function close(except?: Element) {
  document.querySelectorAll(".tip[data-open]").forEach((t) => {
    if (t === except) return;
    t.removeAttribute("data-open");
    t.querySelector(".tip__term")?.setAttribute("aria-expanded", "false");
  });
}

export function setupTips() {
  if (ready) return;
  ready = true;
  document.addEventListener("click", (e) => {
    const target = e.target as Element;
    const term = target.closest?.(".tip__term");
    if (!term) {
      if (!target.closest?.(".tip__body")) close();
      return;
    }
    const tip = term.parentElement!;
    const open = !tip.hasAttribute("data-open");
    close(tip);
    tip.toggleAttribute("data-open", open);
    term.setAttribute("aria-expanded", String(open));
    if (open) place(tip);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.querySelector(".tip[data-open]")) close();
  });
  document.addEventListener("pointerover", (e) => {
    const tip = (e.target as Element).closest?.(".tip");
    if (tip && (e as PointerEvent).pointerType === "mouse") place(tip);
  });
}

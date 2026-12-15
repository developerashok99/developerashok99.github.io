/**
 * The underlined words on Steps pages ([word](#tip "reason"), rendered by tipElement in markdown.ts).
 * The reason shows in one box drawn at the page level (`.tip-pop`), so tables that scroll sideways and
 * cards with container queries can't clip it. Mouse: shown while hovering. Tap or Enter: opens it until
 * another tap, a tap elsewhere or Escape. The reason also stays in the page as the word's description
 * (`.tip__body`, hidden) for screen readers. Listeners sit on the document once, so notes loaded later
 * under a video work too.
 */
let ready = false;
/** the word whose reason is showing, and whether it was opened by a tap (stays) or a hover (follows the mouse) */
let current: HTMLElement | null = null;
let pinned = false;

function pop(): HTMLElement {
  let el = document.querySelector<HTMLElement>("body > .tip-pop");
  if (!el) {
    el = document.createElement("div");
    el.className = "tip-pop";
    // screen readers get the same text as the word's description; this box is only for the eyes
    el.setAttribute("aria-hidden", "true");
    el.hidden = true;
    document.body.append(el);
  }
  return el;
}

/** under the word, kept inside the screen; above it when there is no room below */
function place() {
  if (!current) return;
  const el = pop();
  const r = current.getBoundingClientRect();
  if (!r.width && !r.height) return hide();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const left = Math.max(8, Math.min(r.left, vw - w - 8));
  const below = r.bottom + 6;
  const top = below + h > vh - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : below;
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

function show(term: HTMLElement, byTap: boolean) {
  if (current && current !== term) current.setAttribute("aria-expanded", "false");
  current = term;
  pinned = byTap;
  term.setAttribute("aria-expanded", String(byTap));
  const el = pop();
  el.textContent = term.parentElement?.querySelector(".tip__body")?.textContent ?? "";
  el.hidden = false;
  place();
}

function hide() {
  current?.setAttribute("aria-expanded", "false");
  current = null;
  pinned = false;
  const el = document.querySelector<HTMLElement>("body > .tip-pop");
  if (el) el.hidden = true;
}

export function setupTips() {
  if (ready) return;
  ready = true;
  document.addEventListener("click", (e) => {
    const term = (e.target as Element).closest?.<HTMLElement>(".tip__term");
    if (!term) {
      if (pinned) hide();
      return;
    }
    if (current === term && pinned) hide();
    else show(term, true);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && current) hide();
  });
  document.addEventListener("pointerover", (e) => {
    if ((e as PointerEvent).pointerType !== "mouse" || pinned) return;
    const term = (e.target as Element).closest?.<HTMLElement>(".tip__term");
    if (term) show(term, false);
  });
  document.addEventListener("pointerout", (e) => {
    if ((e as PointerEvent).pointerType !== "mouse" || pinned || !current) return;
    const to = (e as PointerEvent).relatedTarget as Node | null;
    if (!to || !current.contains(to)) hide();
  });
  // the box is fixed to the screen, so it follows its word while the page or a table scrolls
  document.addEventListener("scroll", () => current && requestAnimationFrame(place), { capture: true, passive: true });
  window.addEventListener("resize", () => current && place());
  // a new page (client-side navigation) starts with no reason showing
  document.addEventListener("astro:after-swap", hide);
}

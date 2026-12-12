/**
 * Interactive diagrams: added to every Mermaid flowchart and sequence diagram once it is drawn (src/client/mermaid.ts).
 * - Step through: highlights the diagram one box (or message) at a time, following the arrows from the start,
 *   with a human explanation of each step (content/diagram-notes, put on the block as data-explain at build time).
 *   The explanation card stays in view at the bottom of the screen; keys: → ↓ next, ← ↑ previous, Home / End, Esc.
 * - Hover a box (mouse): its explanation in a small card beside it.
 * - Hide labels: blanks the boxes (or messages); recall each one, then tap it to check.
 * - Tap a box: its explanation, plus related glossary terms (glossary.json, loaded on first use) and the lessons that teach them.
 * Diagrams nobody has explained yet fall back to the glossary alone.
 * Works with a mouse, touch and the keyboard (boxes are focusable; Enter / Space).
 */
import { fetchSealedJson } from "./seal";
import { matchTerms, type Term } from "../lib/term-match";
import { base, pageSignal } from "./page";

interface Step {
  /** the Mermaid node id (flowcharts) or the message's position (sequence diagrams): how explanations are looked up */
  key: string;
  /** elements lit for this step: the box (or message) and the arrow leading to it */
  els: Element[];
  /** what the step is, in words */
  text: string;
  /** label of the arrow that leads here, if any */
  via?: string;
  /** where a branching diagram splits or joins at this box */
  note?: string;
}
interface Model {
  kind: "flow" | "sequence";
  /** the arrows split or join somewhere, so the order is breadth-first rather than one path */
  branching?: boolean;
  steps: Step[];
  /** tappable things: boxes, or messages for sequence diagrams */
  targets: { el: Element; text: string; key: string }[];
}

/** our explanations for one diagram (see src/lib/diagramNotes.ts explainPayload) */
interface Explain {
  o: string;
  b: Record<string, string>;
  m: string[];
}
function readExplain(block: HTMLElement): Explain | null {
  try {
    return block.dataset.explain ? (JSON.parse(block.dataset.explain) as Explain) : null;
  } catch {
    return null;
  }
}

/** the text of a box or label; line breaks (<br> in HTML labels, <tspan> lines in SVG text) become spaces */
function label(el: Element | null | undefined): string {
  if (!el) return "";
  const html = el.querySelector<HTMLElement>(".nodeLabel, .edgeLabel span");
  const text = html ? html.innerText : [...el.querySelectorAll("tspan")].map((t) => t.textContent).join(" ") || el.textContent;
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function flowModel(svg: SVGSVGElement): Model | null {
  const nodes = new Map<string, Element>();
  for (const n of svg.querySelectorAll("g.node")) {
    const m = n.id.match(/flowchart-(.+)-\d+$/);
    if (m) nodes.set(m[1], n);
  }
  if (!nodes.size) return null;
  const keys = [...nodes.keys()].sort((a, b) => b.length - a.length);
  // edge ids are "<prefix>L_<from>_<to>_<n>"; node keys can contain "_", so split using the known keys
  const edges: { from: string; to: string; el: Element; label: string }[] = [];
  for (const p of svg.querySelectorAll("path[id*='L_']")) {
    const m = p.id.match(/L_(.+)_\d+$/);
    if (!m) continue;
    const rest = m[1];
    const from = keys.find((k) => rest.startsWith(`${k}_`) && nodes.has(rest.slice(k.length + 1)));
    if (!from) continue;
    const short = p.id.slice(p.id.indexOf("L_"));
    edges.push({ from, to: rest.slice(from.length + 1), el: p, label: label(svg.querySelector(`[data-id="${short}"]`)) });
  }
  // walk from the boxes nothing points to (in drawing order), following arrows breadth-first
  const incoming = new Set(edges.map((e) => e.to));
  const starts = [...nodes.keys()].filter((k) => !incoming.has(k));
  const queue = starts.length ? [...starts] : [[...nodes.keys()][0]];
  const seen = new Set<string>();
  const steps: Step[] = [];
  const via = new Map<string, (typeof edges)[number]>();
  while (queue.length) {
    const k = queue.shift()!;
    if (seen.has(k)) continue;
    seen.add(k);
    const e = via.get(k);
    const outs = edges.filter((x) => x.from === k);
    const ins = edges.filter((x) => x.to === k);
    const parts: string[] = [];
    if (outs.length > 1) parts.push(`Splits into ${outs.length}: ${outs.map((x) => `${label(nodes.get(x.to))}${x.label ? ` (${x.label})` : ""}`).join("; ")}`);
    if (ins.length > 1) parts.push(`Joins ${ins.length} arrows: from ${ins.map((x) => label(nodes.get(x.from))).join("; ")}`);
    steps.push({ key: k, els: [nodes.get(k)!, ...(e ? [e.el] : [])], text: label(nodes.get(k)), via: e?.label || undefined, note: parts.join(". ") || undefined });
    for (const out of edges.filter((x) => x.from === k)) {
      if (!seen.has(out.to) && !via.has(out.to)) via.set(out.to, out);
      queue.push(out.to);
    }
  }
  // anything unconnected comes last
  for (const [k, el] of nodes) if (!seen.has(k)) steps.push({ key: k, els: [el], text: label(el) });
  const branching = [...nodes.keys()].some((k) => edges.filter((x) => x.from === k).length > 1 || edges.filter((x) => x.to === k).length > 1) || incoming.size === 0;
  return { kind: "flow", branching, steps, targets: [...nodes].map(([key, el]) => ({ el, text: label(el), key })) };
}

function sequenceModel(svg: SVGSVGElement): Model | null {
  const texts = [...svg.querySelectorAll(".messageText")];
  if (!texts.length) return null;
  const lines = [...svg.querySelectorAll("[class*='messageLine']")];
  const steps = texts.map((t, i) => ({ key: String(i), els: [t, ...(lines[i] ? [lines[i]] : [])], text: label(t) }));
  return { kind: "sequence", steps, targets: texts.map((el, i) => ({ el, text: label(el), key: String(i) })) };
}

// ---- glossary lookup (tap a box) ----
let glossaryP: Promise<Term[]> | null = null;
const loadGlossary = () =>
  (glossaryP ??= fetchSealedJson<Term[]>(`${base()}glossary.json`).catch(() => {
    glossaryP = null;
    return [];
  }));
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text?: string) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const btn = (text: string, cls = "btn btn--sm") => Object.assign(el("button", cls, text), { type: "button" as const });

/** listeners of the previous drawing of a block (a theme change redraws it) */
const live = new WeakMap<HTMLElement, AbortController>();
/** the keys that move through the steps, also when a box has the focus */
const STEP_KEYS: Record<string, "next" | "prev" | "first" | "last"> = { ArrowRight: "next", ArrowDown: "next", ArrowLeft: "prev", ArrowUp: "prev", Home: "first", End: "last" };
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function enhance(block: HTMLElement) {
  const svg = block.querySelector<SVGSVGElement>("svg");
  if (!svg) return;
  const kind = svg.getAttribute("aria-roledescription") ?? "";
  const model = kind.startsWith("flowchart") ? flowModel(svg) : kind === "sequence" ? sequenceModel(svg) : null;
  if (!model || model.steps.length < 2) return;
  live.get(block)?.abort();
  const ctl = new AbortController();
  live.set(block, ctl);
  const page = pageSignal();
  page.addEventListener("abort", () => ctl.abort(), { once: true });
  const signal = ctl.signal;
  const explain = readExplain(block);
  const why = (key: string) => (model.kind === "flow" ? explain?.b[key] : explain?.m[Number(key)]) || "";

  block.querySelectorAll(".mm-tools, .mm-panel, .mm-tip").forEach((x) => x.remove());
  // the drawing scrolls sideways on its own, so the explanation card can stick to the bottom of the screen
  const canvas = el("div", "mm-canvas");
  svg.replaceWith(canvas);
  canvas.append(svg);
  block.dataset.interactive = "";
  // the diagram now holds controls, so it is a group rather than a plain image
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", model.kind === "flow" ? "Interactive diagram: tap a box to explain it" : "Interactive sequence diagram");

  const tools = el("div", "mm-tools");
  tools.setAttribute("role", "toolbar");
  tools.setAttribute("aria-label", "Diagram tools");
  const stepBtn = btn("▶ Step through");
  const hideBtn = btn(model.kind === "flow" ? "Hide labels" : "Hide messages");
  stepBtn.setAttribute("aria-pressed", "false");
  hideBtn.setAttribute("aria-pressed", "false");
  tools.append(stepBtn, hideBtn);
  tools.append(el("span", "mm-hint", model.kind === "flow" ? "Tap a box to explain it" : "Tap a message to explain it"));
  const panel = el("div", "mm-panel");
  panel.setAttribute("aria-live", "polite");
  panel.hidden = true;
  const tip = el("div", "mm-tip");
  tip.setAttribute("role", "tooltip");
  tip.id = `mm-tip-${Math.random().toString(36).slice(2, 8)}`;
  tip.hidden = true;
  block.prepend(tools);
  block.append(panel, tip);

  let mode: "none" | "step" | "hide" = "none";
  let i = 0;
  const clear = () => {
    svg.classList.remove("mm-stepping", "mm-quiz");
    svg.querySelectorAll(".mm-seen, .mm-current, .mm-revealed").forEach((x) => x.classList.remove("mm-seen", "mm-current", "mm-revealed"));
    stepBtn.setAttribute("aria-pressed", "false");
    hideBtn.setAttribute("aria-pressed", "false");
    hideTip();
  };
  const close = () => {
    const wasStepping = mode === "step";
    clear();
    mode = "none";
    panel.hidden = true;
    panel.replaceChildren();
    if (wasStepping) stepBtn.focus({ preventScroll: true });
  };

  /** the explanation, then related glossary terms folded away (or open, when there is no explanation) */
  const explainBlock = (key: string, text: string) => {
    const box = el("div", "mm-explain");
    const words = why(key);
    if (words) box.append(el("p", "mm-why", words));
    const defs = el("div", "mm-defs");
    box.append(defs);
    void explainInto(defs, text, !words);
    return box;
  };

  // ---- step through ----
  const keysHint = () => {
    const p = el("p", "mm-keys");
    p.innerHTML = "<kbd>→</kbd> <kbd>↓</kbd> next · <kbd>←</kbd> <kbd>↑</kbd> back · <kbd>Esc</kbd> close";
    return p;
  };
  /** keep the lit box on screen, above the explanation card */
  const reveal = (target: Element) => {
    const r = target.getBoundingClientRect();
    const bottom = window.innerHeight - panel.getBoundingClientRect().height - 16;
    if (r.top < 70 || r.bottom > bottom) target.scrollIntoView({ block: "center", inline: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const renderStep = () => {
    svg.querySelectorAll(".mm-seen, .mm-current").forEach((x) => x.classList.remove("mm-seen", "mm-current"));
    model.steps.slice(0, i + 1).forEach((s, n) => s.els.forEach((e) => e.classList.add(n === i ? "mm-current" : "mm-seen", "mm-seen")));
    const s = model.steps[i];
    const head = el("p", "mm-panel__head");
    head.append(el("span", "mm-count", `Step ${i + 1} of ${model.steps.length}`), el("b", "", s.text));
    const body: HTMLElement[] = [head];
    if (i === 0 && explain?.o) body.push(el("p", "mm-overview", explain.o));
    body.push(explainBlock(s.key, s.text));
    if (s.via) body.push(el("p", "mm-panel__via", `Arrow: ${s.via}`));
    if (s.note) body.push(el("p", "mm-panel__via", s.note));
    if (i === 0 && model.branching) body.push(el("p", "mm-panel__via", "This diagram branches, so the steps follow the arrows outward from the start, level by level."));
    const prev = btn("← Previous");
    const next = btn(i === model.steps.length - 1 ? "Finish" : "Next →", "btn btn--sm btn--primary");
    const done = btn("Close", "btn btn--sm btn--ghost");
    prev.disabled = i === 0;
    prev.addEventListener("click", () => go("prev"));
    next.addEventListener("click", () => (i === model.steps.length - 1 ? close() : go("next")));
    done.addEventListener("click", close);
    const row = el("div", "btn-row");
    row.append(prev, next, done, keysHint());
    body.push(row);
    panel.replaceChildren(...body);
    panel.hidden = false;
    // keyboard users keep their place on the buttons; everyone else keeps the focus where it was
    if (panel.contains(document.activeElement) || document.activeElement === stepBtn) next.focus({ preventScroll: true });
    reveal(s.els[0]);
  };
  const go = (to: "next" | "prev" | "first" | "last") => {
    const last = model.steps.length - 1;
    i = to === "next" ? Math.min(last, i + 1) : to === "prev" ? Math.max(0, i - 1) : to === "first" ? 0 : last;
    renderStep();
  };
  const startStep = (at = 0) => {
    clear();
    mode = "step";
    i = at;
    svg.classList.add("mm-stepping");
    stepBtn.setAttribute("aria-pressed", "true");
    // one diagram steps at a time, so the arrow keys are never ambiguous
    document.dispatchEvent(new CustomEvent("mls:diagram-step", { detail: block }));
    renderStep();
  };
  stepBtn.addEventListener("click", () => (mode === "step" ? close() : startStep()), { signal });
  document.addEventListener("mls:diagram-step", (e) => { if ((e as CustomEvent).detail !== block && mode === "step") close(); }, { signal });
  document.addEventListener("keydown", (e) => {
    if (mode !== "step" || e.altKey || e.ctrlKey || e.metaKey || typing(e.target)) return;
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    const to = STEP_KEYS[e.key];
    if (!to) return;
    e.preventDefault();
    go(to);
  }, { signal });

  // ---- hide labels and recall ----
  const renderQuiz = () => {
    const shown = model.targets.filter((t) => t.el.classList.contains("mm-revealed")).length;
    const p = el("p", "mm-panel__head");
    p.append(el("b", "", `${shown} of ${model.targets.length} revealed`), document.createTextNode(model.kind === "flow" ? " · Say what each box is, then tap it to check." : " · Say what each message is, then tap it to check."));
    const all = btn("Reveal all");
    const again = btn("Hide again");
    const done = btn("Close", "btn btn--sm btn--ghost");
    all.addEventListener("click", () => (model.targets.forEach((t) => t.el.classList.add("mm-revealed")), renderQuiz()));
    again.addEventListener("click", () => (model.targets.forEach((t) => t.el.classList.remove("mm-revealed")), renderQuiz()));
    done.addEventListener("click", close);
    const row = el("div", "btn-row");
    row.append(all, again, done);
    panel.replaceChildren(p, row);
    panel.hidden = false;
  };
  hideBtn.addEventListener("click", () => {
    if (mode === "hide") return close();
    clear();
    mode = "hide";
    svg.classList.add("mm-quiz");
    hideBtn.setAttribute("aria-pressed", "true");
    renderQuiz();
  }, { signal });

  // ---- glossary terms for a box ----
  const explainInto = async (box: HTMLElement, text: string, open: boolean) => {
    const terms = matchTerms(text, await loadGlossary());
    if (!box.isConnected) return;
    if (!terms.length) {
      if (open) box.replaceChildren(el("p", "small muted", "No explanation for this box yet."));
      return;
    }
    const list: HTMLElement[] = [];
    for (const t of terms) {
      const d = el("div", "mm-def");
      d.append(el("b", "", t.t), el("p", "", t.d[0]));
      if (t.l.length) {
        const links = el("p", "small muted");
        links.append("From ");
        t.l.slice(0, 4).forEach((id, n) => {
          if (n) links.append(", ");
          const a = el("a", "", id.replace(/^day0?/, "Day ").replace(/^interview-part/, "Interview Part "));
          a.href = `${base()}lessons/${id}/super-detailed/`;
          links.append(a);
        });
        d.append(links);
      }
      list.push(d);
    }
    if (open) return box.replaceChildren(...list);
    // with an explanation above, the dictionary meanings are extra: folded, one tap away
    const more = el("details", "mm-terms");
    more.append(el("summary", "", `Related terms (${terms.length})`), ...list);
    box.replaceChildren(more);
  };

  // ---- hover a box: its explanation beside it ----
  let tipFor: Element | null = null;
  function hideTip() {
    tip.hidden = true;
    tipFor?.removeAttribute("aria-describedby");
    tipFor = null;
  }
  const showTip = (target: Element, key: string, text: string) => {
    const words = why(key);
    if (!words || mode !== "none") return;
    tip.replaceChildren(el("b", "", text), el("p", "", words));
    tip.hidden = false;
    tipFor = target;
    target.setAttribute("aria-describedby", tip.id);
    // beside the box, inside the diagram's frame: below it, or above when there's no room
    const b = block.getBoundingClientRect();
    const r = target.getBoundingClientRect();
    const w = Math.min(320, b.width - 16);
    tip.style.width = `${w}px`;
    const left = Math.min(Math.max(8, r.left - b.left + r.width / 2 - w / 2), b.width - w - 8);
    tip.style.left = `${left}px`;
    const below = r.bottom - b.top + 8;
    tip.style.top = `${below}px`;
    if (r.bottom + tip.offsetHeight + 8 > window.innerHeight && r.top - b.top - tip.offsetHeight - 8 > 0) tip.style.top = `${r.top - b.top - tip.offsetHeight - 8}px`;
  };

  // ---- tap a box / message ----
  for (const t of model.targets) {
    const target = t.el as HTMLElement;
    target.setAttribute("tabindex", "0");
    target.setAttribute("role", "button");
    target.setAttribute("aria-label", t.text);
    const activate = () => {
      hideTip();
      if (mode === "hide") {
        target.classList.add("mm-revealed");
        return renderQuiz();
      }
      if (mode === "step") {
        const n = model.steps.findIndex((s) => s.els[0] === target);
        if (n >= 0) {
          i = n;
          return renderStep();
        }
        return;
      }
      svg.querySelectorAll(".mm-current").forEach((x) => x.classList.remove("mm-current"));
      target.classList.add("mm-current");
      const done = btn("Close", "btn btn--sm btn--ghost");
      done.addEventListener("click", close);
      const step = btn("▶ Step through from here");
      step.addEventListener("click", () => startStep(Math.max(0, model.steps.findIndex((s) => s.key === t.key))));
      const row = el("div", "btn-row");
      row.append(step, done);
      panel.replaceChildren(el("p", "mm-panel__head", t.text), explainBlock(t.key, t.text), row);
      panel.hidden = false;
    };
    target.addEventListener("click", activate, { signal });
    target.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activate();
      } else if (mode === "none" && STEP_KEYS[e.key]) {
        // arrows on a focused box start the walk-through from that box (and only that: the page-wide handler mustn't also move on)
        e.preventDefault();
        e.stopPropagation();
        startStep(Math.max(0, model.steps.findIndex((s) => s.key === t.key)));
      }
    }, { signal });
    target.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") showTip(target, t.key, t.text); }, { signal });
    target.addEventListener("pointerleave", () => { if (tipFor === target) hideTip(); }, { signal });
    target.addEventListener("focus", () => showTip(target, t.key, t.text), { signal });
    target.addEventListener("blur", () => { if (tipFor === target) hideTip(); }, { signal });
  }
}

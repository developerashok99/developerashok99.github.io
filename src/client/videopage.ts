/**
 * Videos tab and podcast episodes, around the player: the lesson's notes under the video (loaded on demand from the notes pages),
 * the small corner player while reading them, hiding / showing the playlist, and the playlist sheet on phones.
 */
import { setupMermaid } from "./mermaid";
import { activeYouTube, switchPlayerControls } from "./media";
import { pageSignal } from "./page";
import { unsealDocument } from "./seal";
import { prefs, setPrefs } from "./store";
import type { NoteLevel } from "../lib/routes";

/** notes already fetched this session, by URL: switching levels or lectures back and forth is instant */
const cache = new Map<string, Promise<string | null>>();

/** The text of a notes page: its article, without the search-index markers that belong to the notes page. */
export function extractNotes(html: string): { body: string; sections: { id: string; text: string }[] } | null {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const article = doc.querySelector("article.prose");
  if (!article) return null;
  article.querySelectorAll("[data-pagefind-meta], [data-pagefind-ignore]").forEach((e) => e.remove());
  // the notes page's own title repeats the lecture title; the Videos page keeps one h1 (the lecture)
  article.querySelectorAll("h1").forEach((h) => h.remove());
  const sections = [...article.querySelectorAll<HTMLElement>("h2[id]")].map((h) => ({ id: h.id, text: (h.textContent ?? "").replace(/#\s*$/, "").trim() }));
  return { body: article.innerHTML, sections };
}

function fetchNotes(url: string): Promise<string | null> {
  let p = cache.get(url);
  if (!p) {
    // the notes page's content is encrypted like every page: open it before taking the notes out
    p = fetch(url).then((r) => (r.ok ? r.text() : null)).then(async (t) => {
      if (t == null) return null;
      const doc = new DOMParser().parseFromString(t, "text/html");
      return (await unsealDocument(doc)) ? doc.documentElement.outerHTML : null;
    }).catch(() => null);
    cache.set(url, p);
    void p.then((v) => v === null && cache.delete(url)); // a failure is retried next time
  }
  return p;
}

function setupNotes(page: HTMLElement) {
  const box = page.querySelector<HTMLElement>("[data-video-notes]");
  if (!box) return;
  const signal = pageSignal();
  const tabs = [...box.querySelectorAll<HTMLButtonElement>("[data-notes-level]")];
  const body = box.querySelector<HTMLElement>("[data-notes-body]")!;
  const open = box.querySelector<HTMLAnchorElement>("[data-notes-open]")!;
  const jumpWrap = box.querySelector<HTMLElement>("[data-notes-jump-wrap]")!;
  const jump = box.querySelector<HTMLSelectElement>("[data-notes-jump]")!;
  let seq = 0;

  const show = async (tab: HTMLButtonElement) => {
    const my = ++seq;
    tabs.forEach((t) => {
      t.setAttribute("aria-selected", String(t === tab));
      t.tabIndex = t === tab ? 0 : -1;
    });
    body.setAttribute("aria-labelledby", tab.id);
    // on small phones the tab row scrolls sideways; keep the chosen level in view (without moving the page)
    const row = tab.parentElement!;
    if (row.scrollWidth > row.clientWidth) {
      const left = tab.offsetLeft - row.offsetLeft;
      if (left < row.scrollLeft || left + tab.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = left - 8;
    }
    open.href = tab.dataset.notesHref!;
    body.setAttribute("aria-busy", "true");
    const html = await fetchNotes(tab.dataset.notesHref!);
    if (my !== seq || !body.isConnected) return;
    body.removeAttribute("aria-busy");
    const notes = html ? extractNotes(html) : null;
    if (!notes) {
      body.innerHTML = `<p class="muted">The notes couldn't be loaded${navigator.onLine === false ? " while you're offline" : ""}. <a href="${tab.dataset.notesHref}">Open them on their own page</a>.</p>`;
      jumpWrap.hidden = true;
      return;
    }
    body.innerHTML = notes.body;
    setupMermaid(body);
    jump.replaceChildren(new Option("Sections…", ""), ...notes.sections.map((s) => new Option(s.text, s.id)));
    jumpWrap.hidden = notes.sections.length < 3;
  };

  tabs.forEach((t) => t.addEventListener("click", () => {
    setPrefs({ videoNotes: t.dataset.notesLevel as NoteLevel });
    void show(t);
  }, { signal }));
  // arrow keys move between the tabs (tablist pattern)
  box.querySelector('[role="tablist"]')?.addEventListener("keydown", (e) => {
    const k = (e as KeyboardEvent).key;
    if (k !== "ArrowLeft" && k !== "ArrowRight") return;
    const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (i === -1) return;
    const n = tabs[(i + (k === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    n.focus();
    n.click();
  }, { signal });
  jump.addEventListener("change", () => {
    const target = jump.value && body.querySelector<HTMLElement>(`#${CSS.escape(jump.value)}`);
    jump.value = "";
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    // diagrams above the section finish drawing after the jump and push it down: follow it for a moment
    const follow = new ResizeObserver(() => target.scrollIntoView({ block: "start" }));
    follow.observe(body);
    const stop = () => follow.disconnect();
    setTimeout(stop, 2000);
    window.addEventListener("wheel", stop, { once: true, passive: true });
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    signal.addEventListener("abort", stop);
  }, { signal });

  // the pinned tabs bar sits under the sticky video on phones, and section jumps land below both: measure them
  const bar = box.querySelector<HTMLElement>("[data-notes-bar]");
  const stages = [...page.querySelectorAll<HTMLElement>("[data-video-stage]")];
  const measure = () => {
    const stage = stages.find((s) => s.getClientRects().length > 0);
    box.style.setProperty("--stage-h", `${stage ? Math.round(stage.getBoundingClientRect().height) : 0}px`);
    if (bar) box.style.setProperty("--notes-bar-h", `${Math.round(bar.getBoundingClientRect().height)}px`);
  };
  const ro = new ResizeObserver(measure);
  stages.forEach((s) => ro.observe(s));
  if (bar) ro.observe(bar);
  document.addEventListener("mls:pod-view", () => setTimeout(measure), { signal });
  signal.addEventListener("abort", () => ro.disconnect());
  measure();

  const wanted = prefs().videoNotes;
  const first = tabs.find((t) => t.dataset.notesLevel === wanted) ?? tabs.find((t) => t.dataset.notesLevel === "detailed") ?? tabs[0];
  // load once the reader gets near the notes (or straight away on short screens)
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    void show(first);
  }, { rootMargin: "800px 0px" });
  io.observe(box);
  signal.addEventListener("abort", () => io.disconnect());
}

/**
 * While the video plays and the reader scrolls down into the notes, keep it watchable in the corner (wide screens).
 * A podcast page has a stage per format; only the one on screen can go small.
 */
function setupMini(page: HTMLElement) {
  const stages = [...page.querySelectorAll<HTMLElement>("[data-video-stage]")];
  if (!stages.length) return;
  const signal = pageSignal();
  const wide = window.matchMedia("(min-width: 801px)");
  const out = new Map<HTMLElement, boolean>();
  let dismissed = false;
  const update = () => {
    const yt = activeYouTube();
    const playing = !!yt && [1, 3].includes(yt.player.getPlayerState());
    for (const stage of stages) {
      const mine = !!yt && stage.contains(yt.frame);
      const mini = mine && !!out.get(stage) && wide.matches && (playing || stage.classList.contains("is-mini")) && !dismissed && !document.fullscreenElement;
      stage.classList.toggle("is-mini", mini);
      const close = stage.querySelector<HTMLButtonElement>("[data-video-mini-close]");
      if (close) close.hidden = !mini;
    }
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const stage = e.target as HTMLElement;
      out.set(stage, e.intersectionRatio < 0.35 && stage.getClientRects().length > 0);
      if (!out.get(stage)) dismissed = false;
    }
    update();
  }, { threshold: [0, 0.35, 1] });
  stages.forEach((stage) => {
    io.observe(stage);
    stage.querySelector("[data-video-mini-close]")?.addEventListener("click", () => {
      dismissed = true;
      update();
      stage.scrollIntoView({ behavior: "smooth", block: "center" });
    }, { signal });
  });
  document.addEventListener("mls:yt-state", update, { signal });
  document.addEventListener("mls:pod-view", () => setTimeout(update), { signal });
  wide.addEventListener("change", update, { signal });
  signal.addEventListener("abort", () => io.disconnect());
}

function setupPlaylistToggle(page: HTMLElement) {
  const layout = page.querySelector<HTMLElement>("[data-video-layout]");
  const btn = page.querySelector<HTMLButtonElement>("[data-playlist-toggle]");
  if (!layout || !btn) return;
  const render = () => {
    const hidden = prefs().videoPlaylist === "hidden";
    document.documentElement.dataset.playlist = hidden ? "hidden" : "shown";
    btn.setAttribute("aria-pressed", String(!hidden));
    btn.querySelector("[data-text]")!.textContent = hidden ? "Show playlist" : "Hide playlist";
  };
  btn.addEventListener("click", () => {
    setPrefs({ videoPlaylist: prefs().videoPlaylist === "hidden" ? "shown" : "hidden" });
    render();
  }, { signal: pageSignal() });
  render();
}

/** Phones and the app: the "Playlist" button opens the list as a sheet from the bottom (closed by ×, the backdrop, Escape or a pick). */
function setupPlaylistSheet(page: HTMLElement) {
  const open = page.querySelector<HTMLButtonElement>("[data-playlist-open]");
  const list = page.querySelector<HTMLElement>("#course-playlist");
  const backdrop = page.querySelector<HTMLElement>("[data-playlist-backdrop]");
  if (!open || !list || !backdrop) return;
  const signal = pageSignal();
  const root = document.documentElement;
  const show = (on: boolean) => {
    if (on) root.dataset.playlistSheet = "open";
    else delete root.dataset.playlistSheet;
    backdrop.hidden = !on;
    open.setAttribute("aria-expanded", String(on));
  };
  open.addEventListener("click", () => {
    show(true);
    // bring the current item into view; focus moves into the sheet, as in a dialog
    const scroll = list.querySelector<HTMLElement>("[data-video-list]");
    const cur = scroll?.querySelector<HTMLElement>('[aria-current="page"]');
    if (scroll && cur) scroll.scrollTop = cur.offsetTop - scroll.offsetTop - scroll.clientHeight / 3;
    list.querySelector<HTMLElement>("[data-playlist-close]")?.focus();
  }, { signal });
  const close = () => { if (root.dataset.playlistSheet) { show(false); open.focus(); } };
  list.querySelector("[data-playlist-close]")?.addEventListener("click", close, { signal });
  backdrop.addEventListener("click", close, { signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); }, { signal });
  // picking a video navigates; the sheet must not stay open on the next page
  list.addEventListener("click", (e) => { if ((e.target as Element).closest("a")) show(false); }, { signal });
  signal.addEventListener("abort", () => delete root.dataset.playlistSheet);
}

/** "YouTube's own controls (quality menu)": the only way to choose 720p / 1080p in an embedded video. */
function setupControlsSwitch(page: HTMLElement) {
  const box = page.querySelector<HTMLInputElement>("[data-player-youtube]");
  if (!box) return;
  const signal = pageSignal();
  box.checked = prefs().playerControls === "youtube";
  box.addEventListener("change", () => switchPlayerControls(box.checked ? "youtube" : "simple"), { signal });
  document.addEventListener("mls:controls-mode", (e) => (box.checked = (e as CustomEvent<{ mode: string }>).detail.mode === "youtube"), { signal });
}

/** "Keyboard shortcuts": "?" opens the list, Escape or a click elsewhere closes it. */
function setupKeysHelp(page: HTMLElement) {
  const box = page.querySelector<HTMLDetailsElement>("[data-video-keys]");
  if (!box) return;
  const signal = pageSignal();
  document.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement | null;
    if (t?.closest("input, textarea, select, [contenteditable='true']")) return;
    if (e.key === "?") { box.open = !box.open; e.preventDefault(); }
    else if (e.key === "Escape" && box.open) box.open = false;
  }, { signal });
  document.addEventListener("click", (e) => { if (box.open && !box.contains(e.target as Node)) box.open = false; }, { signal });
}

export function setupVideoPage() {
  const page = document.querySelector<HTMLElement>("[data-video-page], [data-podcast-page]");
  if (!page) return;
  setupControlsSwitch(page);
  setupKeysHelp(page);
  // podcast pages: keep the current episode visible in the list (the Videos tab does this in videos.ts)
  if (page.dataset.podcastPage) {
    const list = page.querySelector<HTMLElement>("[data-video-list]");
    const cur = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (list && cur) list.scrollTop = cur.offsetTop - list.offsetTop - list.clientHeight / 3;
  }
  setupPlaylistToggle(page);
  setupPlaylistSheet(page);
  setupNotes(page);
  setupMini(page);
}

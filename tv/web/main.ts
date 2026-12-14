/**
 * Mule Learning TV: the course videos and a player driven by a TV remote. Nothing else: no sign-in, no notes.
 * Keys: arrows move the focus, OK presses, Back goes back one step (MainActivity asks window.tvBack first), media keys always work.
 * While a video plays with the controls hidden, Left / Right jump 5 s without bringing the controls up.
 */
import { backStep, clock, continueVideo, hiddenKey, mediaKey, neighbours, qualityLabel, resumeAt, seekTarget, SKIP_SECONDS, SPEEDS, speedLabel, step, type TvVideo } from "../../src/lib/tv";

/** filled from videos.json (written by scripts/tv-videos.mjs) at start */
let videos: TvVideo[] = [];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- what this TV remembers (only on this TV) ----------
const POS = "tv.pos"; // { [id]: seconds }
const DONE = "tv.done"; // [id]
const LAST = "tv.last";
const SPEED = "tv.speed";
const read = <T>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return d; } };
const positions = () => read<Record<string, number>>(POS, {});
const done = () => new Set(read<string[]>(DONE, []));
function savePosition(id: string, at: number, duration: number) {
  localStorage.setItem(POS, JSON.stringify({ ...positions(), [id]: Math.floor(at) }));
  localStorage.setItem(LAST, JSON.stringify(id));
  // watching 90% counts as watched, as on the website
  if (duration > 0 && at / duration >= 0.9 && !done().has(id)) localStorage.setItem(DONE, JSON.stringify([...done(), id]));
}

// ---------- the list ----------
let listIndex = 0;
const listItems = () => [...document.querySelectorAll<HTMLButtonElement>("#list-screen .continue, #list-screen .item")];

function renderList(focusId?: string) {
  const pos = positions();
  const watched = done();
  $("count").textContent = `${videos.length} videos`;
  const last = continueVideo(videos, read<string | null>(LAST, null));
  const cont = $("continue");
  cont.replaceChildren();
  if (last) {
    const b = document.createElement("button");
    b.className = "continue";
    b.dataset.id = last.id;
    b.innerHTML = `<strong></strong><small></small>`;
    b.querySelector("strong")!.textContent = `▶ Continue: ${last.label} · ${last.title}`;
    b.querySelector("small")!.textContent = pos[last.id] ? `from ${clock(pos[last.id])}` : "";
    cont.append(b);
  }
  const list = $("list");
  list.replaceChildren();
  let section = "";
  for (const v of videos) {
    if (v.section !== section) {
      section = v.section;
      const h = document.createElement("h2");
      h.textContent = section;
      list.append(h);
    }
    const b = document.createElement("button");
    b.className = "item";
    b.dataset.id = v.id;
    if (watched.has(v.id)) b.dataset.done = "";
    b.innerHTML = `<strong></strong><small></small><span class="bar-mini"><span></span></span>`;
    b.querySelector("strong")!.textContent = `${v.label} · ${v.title}`;
    b.querySelector("small")!.textContent = v.duration ? clock(v.duration) : "";
    const share = watched.has(v.id) ? 1 : v.duration && pos[v.id] ? Math.min(1, pos[v.id] / v.duration) : 0;
    (b.querySelector(".bar-mini span") as HTMLElement).style.width = `${Math.round(share * 100)}%`;
    list.append(b);
  }
  const items = listItems();
  const at = focusId ? items.findIndex((b) => b.classList.contains("item") && b.dataset.id === focusId) : 0;
  focusList(at === -1 ? 0 : at);
}

function focusList(i: number) {
  const items = listItems();
  listIndex = step(i, 0, items.length);
  const b = items[listIndex];
  if (!b) return;
  b.focus({ preventScroll: true });
  // keep the focused row in the upper third, so what comes next is visible
  const list = $("list");
  const top = b.classList.contains("continue") ? 0 : b.offsetTop - list.offsetTop - list.clientHeight / 3;
  list.scrollTop = Math.max(0, top);
}

function listKey(e: KeyboardEvent) {
  if (e.key === "ArrowDown") focusList(listIndex + 1);
  else if (e.key === "ArrowUp") focusList(listIndex - 1);
  else if (e.key === "Enter") {
    const id = listItems()[listIndex]?.dataset.id;
    if (id) open(id);
  } else return;
  e.preventDefault();
}

// ---------- the player ----------
interface YTPlayer {
  playVideo(): void; pauseVideo(): void; seekTo(s: number, allow: boolean): void; getCurrentTime(): number; getDuration(): number;
  getPlayerState(): number; setPlaybackRate(r: number): void; loadVideoById(o: { videoId: string; startSeconds: number }): void;
  getPlaybackQuality?(): string;
}
declare global {
  interface Window { tvBack?: () => boolean; TvApp?: { keepAwake(on: boolean): void } }
}

/** YouTube's IFrame API, typed here only as far as the TV app uses it (the website declares its own window.YT) */
const yt = () => (window as unknown as { YT?: { Player: new (el: HTMLElement, o: object) => YTPlayer } }).YT;
const api = window as unknown as { onYouTubeIframeAPIReady?: () => void };

let player: YTPlayer | null = null;
let ready = false;
let current: TvVideo | null = null;
let speed = SPEEDS.includes(read<number>(SPEED, 1)) ? read<number>(SPEED, 1) : 1;
let barIndex = 2; // Play / Pause
// with the controls up, the focus is on the timeline (Left / Right move 5 s) or on the row of buttons
let row: "timeline" | "buttons" = "buttons";
// the Settings menu, or its Speed list
let menu: "settings" | "speed" | null = null;
let menuIndex = 0;
// what YouTube is playing now ("hd1080"); YouTube picks it, apps can't
let quality = "";
let hideTimer = 0;
let osdTimer = 0;
// quick presses of ±5 s add up from where the last one aimed, not from where YouTube has got to
let lastSeek = { to: 0, at: 0 };

const barButtons = () => [...document.querySelectorAll<HTMLButtonElement>("#buttons button")];
const menuItems = () => [...$("menu").querySelectorAll<HTMLButtonElement>("button")];

function loadApi(): Promise<void> {
  if (yt()?.Player) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), 30000);
    api.onYouTubeIframeAPIReady = () => { clearTimeout(t); resolve(); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { clearTimeout(t); reject(new Error("load")); };
    document.head.append(s);
  });
}

function showMessage(title: string, text: string) {
  const frame = document.querySelector(".frame")!;
  frame.querySelector(".message")?.remove();
  const m = document.createElement("div");
  m.className = "message";
  m.innerHTML = "<strong></strong><span class=muted></span>";
  m.querySelector("strong")!.textContent = title;
  m.querySelector("span")!.textContent = text;
  frame.append(m);
  showBar(false);
}
const clearMessage = () => document.querySelector(".frame .message")?.remove();

async function open(id: string) {
  const v = videos.find((x) => x.id === id);
  if (!v) return;
  current = v;
  $("list-screen").hidden = true;
  $("player-screen").hidden = false;
  $("now-title").textContent = v.label;
  quality = "";
  closeMenu(false);
  row = "buttons";
  const nb = neighbours(videos, v.id);
  barButtons().find((b) => b.dataset.act === "prev")!.disabled = !nb.prev;
  barButtons().find((b) => b.dataset.act === "next")!.disabled = !nb.next;
  localStorage.setItem(LAST, JSON.stringify(v.id));
  clearMessage();
  const start = resumeAt(positions()[v.id], v.start, v.duration);
  lastSeek = { to: start, at: 0 };
  focusBar(2);
  if (!navigator.onLine) return showMessage("No internet connection", "Connect the TV to the internet, then press Back and open the video again.");
  if (player && ready) {
    player.loadVideoById({ videoId: v.yt, startSeconds: start });
    return;
  }
  try {
    await loadApi();
  } catch {
    return showMessage("YouTube didn't load", "Check the internet connection, then press Back and open the video again.");
  }
  if (player) return; // a second open while the API was loading: the first one creates the player
  player = new (yt()!.Player)($("yt"), {
    host: "https://www.youtube-nocookie.com",
    videoId: v.yt,
    playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3, playsinline: 1, start: Math.floor(start), origin: location.origin },
    events: {
      onReady: () => {
        ready = true;
        document.querySelector<HTMLIFrameElement>(".frame iframe")?.setAttribute("tabindex", "-1");
        player!.setPlaybackRate(speed);
        // the player may have been created for an earlier video than the one now chosen
        if (current && current.yt !== v.yt) player!.loadVideoById({ videoId: current.yt, startSeconds: resumeAt(positions()[current.id], current.start, current.duration) });
        else player!.playVideo();
      },
      onStateChange: (e: { data: number }) => onState(e.data),
      onPlaybackQualityChange: (e: { data: string }) => { quality = e.data; tick(); },
      onError: () => showMessage("This video can't be played", "Press Back for the list, or choose Next."),
    },
  });
}

function onState(state: number) {
  // buffering counts as playing: a short wait mustn't flip the button or pop the controls up
  const playing = state === 1 || state === 3;
  // the app keeps the TV from dimming only while something plays
  window.TvApp?.keepAwake(playing);
  const btn = $("play-btn");
  btn.textContent = playing ? "❚❚ Pause" : "▶ Play";
  if (state === 1) {
    clearMessage();
    player!.setPlaybackRate(speed); // YouTube resets the speed when a new video loads
    quality = player!.getPlaybackQuality?.() || quality;
    scheduleHide();
  } else if (!playing) showBar(false);
  if (state === 2) save();
  if (state === 0 && current) {
    save();
    const { next } = neighbours(videos, current.id);
    if (next) { osd(`Next: ${next.label}`); open(next.id); }
  }
}

function save() {
  if (!player || !ready || !current) return;
  const d = player.getDuration();
  if (d > 0) savePosition(current.id, player.getCurrentTime(), d);
}

function tick() {
  if ($("player-screen").hidden || !player || !ready) return;
  const at = player.getCurrentTime() || 0;
  const d = player.getDuration() || current?.duration || 0;
  const q = qualityLabel(quality);
  $("time").textContent = `${clock(at)} / ${clock(d)}${q ? ` · ${q}` : ""}`;
  $("progress").style.width = d ? `${(at / d) * 100}%` : "0";
}

function osd(text: string) {
  const o = $("osd");
  o.textContent = text;
  o.hidden = false;
  clearTimeout(osdTimer);
  osdTimer = window.setTimeout(() => (o.hidden = true), 1200);
}

/** the focus goes where the reader is: the open menu, the timeline or the buttons */
function focusCurrent() {
  if (menu) menuItems()[menuIndex]?.focus({ preventScroll: true });
  else if (row === "timeline") $("timeline").focus({ preventScroll: true });
  else barButtons()[barIndex]?.focus({ preventScroll: true });
}

function showBar(autoHide = true) {
  // a pause after Back must not pull the focus away from the list
  if ($("player-screen").hidden) return;
  $("bar").removeAttribute("data-hidden");
  focusCurrent();
  if (autoHide) scheduleHide();
  else clearTimeout(hideTimer);
}
function hideBar() {
  closeMenu(false);
  row = "buttons";
  clearTimeout(hideTimer);
  $("bar").setAttribute("data-hidden", "");
}
function scheduleHide() {
  clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    if (menu || ![1, 3].includes(player?.getPlayerState() ?? -1)) return;
    hideBar();
  }, 4000);
}
const barHidden = () => $("bar").hasAttribute("data-hidden");

function focusBar(i: number) {
  const buttons = barButtons();
  // skip Previous / Next when there is none
  let to = step(i, 0, buttons.length);
  const dir = i < barIndex ? -1 : 1;
  while (buttons[to]?.disabled && to + dir >= 0 && to + dir < buttons.length) to += dir;
  if (buttons[to]?.disabled) to = barIndex;
  barIndex = to;
  buttons[barIndex]?.focus({ preventScroll: true });
}

function seekBy(delta: number) {
  if (!player || !ready) return;
  const now = Date.now();
  // count on from the last jump while presses come quickly, or while YouTube is still buffering it
  // (on a slow connection it reports the old place for a few seconds)
  const catchingUp = player.getPlayerState() === 3 && now - lastSeek.at < 8000;
  const from = now - lastSeek.at < 1500 || catchingUp ? lastSeek.to : player.getCurrentTime();
  const to = seekTarget(from, delta, player.getDuration());
  lastSeek = { to, at: now };
  player.seekTo(to, true);
  osd(`${delta < 0 ? "−" : "+"}${Math.abs(delta)} s · ${clock(to)}`);
  tick();
}

function act(a: string) {
  if (!current) return;
  const nb = neighbours(videos, current.id);
  switch (a) {
    case "playPause":
      if (!player || !ready) return;
      if ([1, 3].includes(player.getPlayerState())) player.pauseVideo();
      else player.playVideo();
      return;
    case "play": return player?.playVideo();
    case "pause": return player?.pauseVideo();
    case "back5": return seekBy(-SKIP_SECONDS);
    case "forward5": return seekBy(SKIP_SECONDS);
    case "next": if (nb.next) { save(); open(nb.next.id); } return;
    case "prev": if (nb.prev) { save(); open(nb.prev.id); } return;
    case "settings": return openSettings();
  }
}

// ---------- Settings: Speed, and the quality YouTube is playing ----------
function renderMenu(items: { text: string; checked?: boolean }[], note = "") {
  const box = $("menu");
  box.replaceChildren(...items.map((it) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", it.checked == null ? "menuitem" : "menuitemradio");
    if (it.checked != null) b.setAttribute("aria-checked", String(it.checked));
    b.textContent = it.text;
    return b;
  }));
  if (note) {
    const p = document.createElement("p");
    p.className = "menu__note";
    p.textContent = note;
    box.append(p);
  }
  box.hidden = false;
  menuItems()[menuIndex]?.focus();
  clearTimeout(hideTimer);
}
function openSettings(note = "") {
  menu = "settings";
  if (!note) menuIndex = 0;
  const q = qualityLabel(quality);
  renderMenu([{ text: `Speed: ${speed === 1 ? "Normal" : speedLabel(speed)}  ›` }, { text: `Quality: Auto${q ? ` (${q} now)` : ""}` }], note);
}
function openSpeed() {
  menu = "speed";
  menuIndex = SPEEDS.indexOf(speed);
  renderMenu(SPEEDS.map((s) => ({ text: s === 1 ? "1× Normal" : speedLabel(s), checked: s === speed })));
}
/** pick the focused menu item */
function choose() {
  if (menu === "speed") { setSpeed(SPEEDS[menuIndex]); closeMenu(); return; }
  if (menuIndex === 0) openSpeed();
  // YouTube chooses the quality itself from the screen and the internet speed; its player takes no choice from apps
  else openSettings("YouTube picks the quality by itself, from the TV's screen and internet speed. Apps can't change it. A faster connection gives a sharper picture.");
}
function closeMenu(refocus = true) {
  $("menu").hidden = true;
  menu = null;
  if (!refocus) return;
  focusBar(barIndex);
  scheduleHide();
}
function setSpeed(s: number) {
  speed = s;
  localStorage.setItem(SPEED, JSON.stringify(s));
  player?.setPlaybackRate(s);
  osd(`Speed ${speedLabel(s)}`);
}

function playerKey(e: KeyboardEvent) {
  const a = mediaKey(e.key);
  if (a) { e.preventDefault(); act(a); return; }
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter"].includes(e.key)) return;
  e.preventDefault();
  if (menu) {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      menuIndex = step(menuIndex, e.key === "ArrowUp" ? -1 : 1, menuItems().length);
      menuItems()[menuIndex].focus();
    } else if (e.key === "Enter") choose();
    return;
  }
  // controls hidden: Left / Right jump 5 s and only the small message shows; other keys bring the controls up
  if (barHidden()) {
    const h = hiddenKey(e.key);
    if (h === "show") showBar();
    else act(h);
    return;
  }
  if (row === "timeline") {
    if (e.key === "ArrowLeft") act("back5");
    else if (e.key === "ArrowRight") act("forward5");
    else if (e.key === "ArrowDown") { row = "buttons"; focusCurrent(); }
    else if (e.key === "Enter") act("playPause");
  } else {
    if (e.key === "ArrowLeft") focusBar(barIndex - 1);
    else if (e.key === "ArrowRight") focusBar(barIndex + 1);
    else if (e.key === "ArrowUp") { row = "timeline"; focusCurrent(); }
    else if (e.key === "Enter") act(barButtons()[barIndex].dataset.act!);
  }
  scheduleHide();
}

/** Back, one step at a time: the Speed list → Settings → close the menu → hide the controls → the list. False on the list: the app closes. */
window.tvBack = () => {
  if ($("player-screen").hidden) return false;
  const message = !!document.querySelector(".frame .message");
  switch (backStep({ menu, barShown: !barHidden(), message })) {
    case "toSettings": menuIndex = 0; openSettings(); return true;
    case "closeMenu": closeMenu(); return true;
    case "hideBar": hideBar(); return true;
  }
  save();
  player?.pauseVideo();
  hideBar();
  $("player-screen").hidden = true;
  $("list-screen").hidden = false;
  renderList(current?.id);
  return true;
};

document.addEventListener("keydown", (e) => {
  // a browser (testing on a computer): Escape or Backspace stand in for the remote's Back
  if (e.key === "Escape" || e.key === "Backspace" || e.key === "GoBack") { e.preventDefault(); window.tvBack!(); return; }
  if ($("player-screen").hidden) listKey(e);
  else playerKey(e);
}, true);
// clicks (a mouse, or a remote that sends taps): the same actions
document.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>("button");
  if (!b) return;
  if (b.dataset.act) { barIndex = barButtons().indexOf(b); row = "buttons"; act(b.dataset.act); }
  else if (b.parentElement?.id === "menu") { menuIndex = menuItems().indexOf(b); choose(); }
  else if (b.dataset.id) open(b.dataset.id);
});
// YouTube's frame must never keep the focus, or the remote's keys would go to it
window.addEventListener("blur", () => setTimeout(() => {
  if (document.activeElement?.tagName === "IFRAME") focusCurrent();
}));
document.addEventListener("visibilitychange", () => { if (document.hidden) { save(); player?.pauseVideo(); } });

setInterval(tick, 500);
setInterval(() => { if (player?.getPlayerState() === 1) save(); }, 5000);
fetch("./videos.json").then((r) => r.json()).then((list: TvVideo[]) => { videos = list; renderList(); });

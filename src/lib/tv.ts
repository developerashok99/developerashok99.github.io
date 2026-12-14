/**
 * The TV app (tv/): the course videos, the remote's keys and where to resume. Kept free of the browser so it can be unit tested.
 */
import { SPEEDS } from "./player";

export { SPEEDS };

/** one course video, as the TV app's list holds it (built from config/media.json by scripts/tv-videos.mjs) */
export interface TvVideo {
  id: string;
  /** "Day 5" */
  label: string;
  title: string;
  section: string;
  /** YouTube video id */
  yt: string;
  /** where the lecture starts in the YouTube video, in seconds */
  start: number;
  /** seconds, when known */
  duration: number | null;
}

/** how far the back / forward buttons jump */
export const SKIP_SECONDS = 5;

/** A jump of `delta` seconds from `at`, kept inside the video (and a little before its end, so it doesn't end by accident). */
export function seekTarget(at: number, delta: number, duration: number): number {
  const end = duration > 0 ? Math.max(0, duration - 1) : Infinity;
  return Math.min(end, Math.max(0, at + delta));
}

/** Where to start a video: the saved place, unless it's at the very start or end (then from the lecture's start). */
export function resumeAt(saved: number | undefined, start: number, duration: number | null): number {
  if (saved == null || saved < start + 10) return start;
  if (duration && saved > duration - 30) return start;
  return saved;
}

/** the video before and after `id` in course order */
export function neighbours(list: TvVideo[], id: string): { prev: TvVideo | null; next: TvVideo | null } {
  const i = list.findIndex((v) => v.id === id);
  if (i === -1) return { prev: null, next: null };
  return { prev: list[i - 1] ?? null, next: list[i + 1] ?? null };
}

/** 1:05 or 1:02:03 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** "1×", "1.25×" */
export const speedLabel = (s: number) => `${s}×`;

/** Moving through a row or a list with the remote: stops at the ends instead of wrapping (wrapping on a TV is disorienting). */
export function step(index: number, by: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, index + by));
}

export type RemoteAction = "playPause" | "play" | "pause" | "back5" | "forward5" | "next" | "prev" | null;

/** The remote's media keys (they work whether the controls show or not). Arrow keys and OK are handled by focus instead. */
export function mediaKey(key: string): RemoteAction {
  switch (key) {
    case "MediaPlayPause": return "playPause";
    case "MediaPlay": return "play";
    case "MediaPause": return "pause";
    case "MediaRewind": return "back5";
    case "MediaFastForward": return "forward5";
    case "MediaTrackNext": return "next";
    case "MediaTrackPrevious": return "prev";
    default: return null;
  }
}

/** The video to offer as "Continue": the last one opened, if it is still in the list. */
export function continueVideo(list: TvVideo[], lastId: string | null): TvVideo | null {
  return (lastId && list.find((v) => v.id === lastId)) || null;
}

/**
 * Arrow keys while the controls are hidden: Left / Right jump back / forward without bringing the controls up
 * (only the small "+5 s" message shows); any other key brings them up.
 */
export function hiddenKey(key: string): "back5" | "forward5" | "show" {
  if (key === "ArrowLeft") return "back5";
  if (key === "ArrowRight") return "forward5";
  return "show";
}

/** What Back does in the player, one step at a time: an open menu closes, then the controls hide, then you leave for the list. */
export function backStep(o: { menu: "settings" | "speed" | null; barShown: boolean; message: boolean }): "toSettings" | "closeMenu" | "hideBar" | "leave" {
  if (o.message) return "leave";
  if (o.menu === "speed") return "toSettings";
  if (o.menu) return "closeMenu";
  return o.barShown ? "hideBar" : "leave";
}

/** YouTube's quality names as people know them ("hd1080" → "1080p"); YouTube chooses the quality itself. */
export function qualityLabel(q: string | undefined): string {
  const names: Record<string, string> = { tiny: "144p", small: "240p", medium: "360p", large: "480p", hd720: "720p", hd1080: "1080p", hd1440: "1440p", hd2160: "4K", highres: "4K+" };
  return (q && names[q]) || "";
}

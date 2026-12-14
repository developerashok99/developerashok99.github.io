import { describe, expect, it } from "vitest";
import { backStep, clock, continueVideo, hiddenKey, mediaKey, neighbours, qualityLabel, resumeAt, seekTarget, step, type TvVideo } from "../../src/lib/tv";

const v = (id: string): TvVideo => ({ id, label: id, title: id, section: "s", yt: "x", start: 0, duration: null });
const list = [v("a"), v("b"), v("c")];

describe("TV app", () => {
  it("jumps 5 seconds without leaving the video", () => {
    expect(seekTarget(100, 5, 600)).toBe(105);
    expect(seekTarget(3, -5, 600)).toBe(0);
    expect(seekTarget(598, 5, 600)).toBe(599);
    expect(seekTarget(10, 5, 0)).toBe(15); // length not known yet
  });

  it("resumes where you stopped, but not right at the start or the end", () => {
    expect(resumeAt(undefined, 0, 600)).toBe(0);
    expect(resumeAt(5, 0, 600)).toBe(0);
    expect(resumeAt(300, 0, 600)).toBe(300);
    expect(resumeAt(590, 0, 600)).toBe(0);
    expect(resumeAt(20, 30, 600)).toBe(30); // before the lecture's own start
  });

  it("finds the previous and next video", () => {
    expect(neighbours(list, "a")).toEqual({ prev: null, next: list[1] });
    expect(neighbours(list, "c")).toEqual({ prev: list[1], next: null });
    expect(neighbours(list, "zz")).toEqual({ prev: null, next: null });
  });

  it("shows times like a player", () => {
    expect(clock(65)).toBe("1:05");
    expect(clock(3723)).toBe("1:02:03");
    expect(clock(NaN)).toBe("0:00");
  });

  it("moves through a list and stops at the ends", () => {
    expect(step(0, -1, 3)).toBe(0);
    expect(step(1, 1, 3)).toBe(2);
    expect(step(2, 1, 3)).toBe(2);
    expect(step(0, 1, 0)).toBe(0);
  });

  it("understands the remote's media keys", () => {
    expect(mediaKey("MediaPlayPause")).toBe("playPause");
    expect(mediaKey("MediaFastForward")).toBe("forward5");
    expect(mediaKey("MediaTrackNext")).toBe("next");
    expect(mediaKey("ArrowLeft")).toBeNull();
  });

  it("offers Continue only for a video that is still in the list", () => {
    expect(continueVideo(list, "b")).toBe(list[1]);
    expect(continueVideo(list, "gone")).toBeNull();
    expect(continueVideo(list, null)).toBeNull();
  });

  it("while the controls are hidden, Left and Right jump 5 s without showing them; other keys show them", () => {
    expect(hiddenKey("ArrowLeft")).toBe("back5");
    expect(hiddenKey("ArrowRight")).toBe("forward5");
    expect(hiddenKey("ArrowUp")).toBe("show");
    expect(hiddenKey("Enter")).toBe("show");
  });

  it("Back goes one step at a time: menu, then the controls, then the list", () => {
    expect(backStep({ menu: "speed", barShown: true, message: false })).toBe("toSettings");
    expect(backStep({ menu: "settings", barShown: true, message: false })).toBe("closeMenu");
    expect(backStep({ menu: null, barShown: true, message: false })).toBe("hideBar");
    expect(backStep({ menu: null, barShown: false, message: false })).toBe("leave");
    // an error message on screen: straight back to the list
    expect(backStep({ menu: null, barShown: true, message: true })).toBe("leave");
  });

  it("names YouTube's qualities the way people know them", () => {
    expect(qualityLabel("hd1080")).toBe("1080p");
    expect(qualityLabel("hd720")).toBe("720p");
    expect(qualityLabel("large")).toBe("480p");
    expect(qualityLabel("unknown")).toBe("");
    expect(qualityLabel(undefined)).toBe("");
  });
});

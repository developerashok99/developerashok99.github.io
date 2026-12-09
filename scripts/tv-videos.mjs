// Writes tv/web/public/videos.json: every course video in order (the same list as the Videos tab), for the TV app.
// Loads src/lib/content.ts through Vite so the TV app reads media.json and the notes exactly as the site does.
import fs from "node:fs";
import { createServer } from "vite";

fs.mkdirSync(new URL("../tv/web/public/", import.meta.url), { recursive: true });

const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
try {
  const { getCourses, getLessons } = await server.ssrLoadModule("/src/lib/content.ts");
  const videos = getLessons().filter((l) => l.lecture?.youtubeId);
  const sectionOf = new Map(getCourses().flatMap((c) => c.sections).flatMap((s) => s.lessons.map((id) => [id, s.title])));
  const out = videos.map((l) => ({
    id: l.id,
    label: l.label,
    title: l.title,
    section: sectionOf.get(l.id) ?? "",
    yt: l.lecture.youtubeId,
    start: l.lecture.start || 0,
    duration: l.lecture.duration ?? null,
  }));
  if (!out.length) throw new Error("no course videos found in config/media.json");
  fs.writeFileSync(new URL("../tv/web/public/videos.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
  console.log(`tv/web/public/videos.json: ${out.length} videos`);
} finally {
  await server.close();
}

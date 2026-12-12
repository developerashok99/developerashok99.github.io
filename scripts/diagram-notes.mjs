// Diagram explanations (content/diagram-notes/<lesson>.json):
//   node scripts/diagram-notes.mjs extract day14   → the lesson's detailed-notes and Deep dive diagrams with their boxes, hashes and nearby text (JSON)
//   node scripts/diagram-notes.mjs check [day14]   → coverage: diagrams with no explanations, missing boxes, stale entries (exit 1 on stale/unknown)
import fs from "node:fs";
import path from "node:path";
import { createServer } from "vite";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);
const DIR = path.join(ROOT, "content/diagram-notes");
const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const { diagramHash, parseDiagram, checkNotes } = await server.ssrLoadModule("/src/lib/diagramNotes.ts");

/** the mermaid blocks of a notes file, each with the heading it sits under and the text around it */
function diagramsOf(lesson) {
  // the detailed notes, then the lesson's Deep dive notes (content/deep-dive/), which have their own diagrams
  return [path.join(ROOT, ".notes/detailed", `${lesson}.md`), path.join(ROOT, "content/deep-dive", `${lesson}.md`)].flatMap(diagramsIn);
}

function diagramsIn(file) {
  if (!fs.existsSync(file)) return [];
  const text = fs.readFileSync(file, "utf8");
  const out = [];
  const re = /```mermaid\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(0, m.index);
    const heading = [...before.matchAll(/^#{1,4} .*$/gm)].at(-1)?.[0] ?? "";
    out.push({ source: m[1], heading, before: before.slice(-900), after: text.slice(m.index + m[0].length, m.index + m[0].length + 600) });
  }
  return out;
}

const lessons = () => fs.readdirSync(path.join(ROOT, ".notes/detailed")).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort();
const [cmd, only] = process.argv.slice(2);
try {
  if (cmd === "extract") {
    const items = diagramsOf(only).map((d, i) => {
      const p = parseDiagram(d.source);
      return { n: i + 1, hash: diagramHash(d.source), kind: p.kind, heading: d.heading, boxes: p.nodes, messages: p.messages, source: d.source.trim(), textBefore: d.before, textAfter: d.after };
    }).filter((d) => d.kind !== "other");
    console.log(JSON.stringify({ lesson: only, diagrams: items }, null, 1));
  } else if (cmd === "check") {
    let bad = 0;
    let total = 0;
    let done = 0;
    for (const lesson of only ? [only] : lessons()) {
      const sources = diagramsOf(lesson).map((d) => d.source);
      const count = sources.filter((s) => parseDiagram(s).kind !== "other").length;
      total += count;
      const f = path.join(DIR, `${lesson}.json`);
      const notes = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : { lesson, diagrams: [] };
      const r = checkNotes(notes, sources);
      done += count - r.missing.length;
      const unknown = r.gaps.filter((g) => g.includes("unknown box"));
      if (r.stale.length || unknown.length) bad++;
      if (r.missing.length || r.stale.length || r.gaps.length) {
        console.log(`${lesson}: ${count - r.missing.length}/${count} diagrams explained${r.stale.length ? `, ${r.stale.length} stale` : ""}${r.gaps.length ? `, ${r.gaps.length} gaps` : ""}`);
        for (const g of r.gaps.slice(0, 8)) console.log(`   ${g}`);
      }
    }
    console.log(`\n${done}/${total} diagrams explained`);
    process.exitCode = bad ? 1 : 0;
  } else {
    console.log("usage: node scripts/diagram-notes.mjs extract <lesson> | check [lesson]");
  }
} finally {
  await server.close();
}

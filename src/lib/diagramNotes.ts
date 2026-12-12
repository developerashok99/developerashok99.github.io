/**
 * Human explanations for the boxes of the notes' diagrams (content/diagram-notes/<lesson>.json).
 * A diagram is identified by a hash of its Mermaid source, so when the notes repo changes a diagram its old
 * explanations simply stop matching (the page falls back to the glossary) instead of describing the wrong thing.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export interface DiagramNote {
  hash: string;
  /** one or two sentences: what the whole picture shows, read before the first step */
  overview: string;
  /** flowcharts: Mermaid node id → explanation */
  boxes?: Record<string, string>;
  /** sequence diagrams: one explanation per message, in order */
  messages?: string[];
}
export interface LessonDiagramNotes {
  lesson: string;
  diagrams: DiagramNote[];
}

/** the same source gives the same hash whatever the line endings or trailing spaces */
export function diagramHash(source: string): string {
  const norm = source.replace(/\r/g, "").split("\n").map((l) => l.trimEnd()).join("\n").trim();
  return createHash("sha1").update(norm).digest("hex").slice(0, 12);
}

export type DiagramKind = "flow" | "sequence" | "other";
export interface ParsedDiagram {
  kind: DiagramKind;
  /** flowcharts: node id → its label (the id itself when the box has no label of its own) */
  nodes: { id: string; label: string }[];
  /** sequence diagrams: message texts in order */
  messages: string[];
}

const SHAPE = /([A-Za-z0-9_]+)\s*(\(\(\(|\(\(|\(\[|\[\[|\[\(|\[\/|\[\\|\{\{|\[|\(|\{|>)\s*("([^"]*)"|[^\]\)\}]*?)\s*(\)\)\)|\)\)|\]\)|\]\]|\)\]|\/\]|\\\]|\}\}|\]|\)|\})/g;
// direction words (TD, LR, RL, BT…) only appear on the header and "direction" lines, which are skipped, so they can be box ids
const KEYWORDS = new Set(["flowchart", "graph", "subgraph", "end", "direction", "style", "classDef", "class", "click", "linkStyle"]);

const clean = (s: string) => s.replace(/<br\s*\/?>/gi, " ").replace(/["`]/g, "").replace(/&quot;/g, "").replace(/\s+/g, " ").trim();

/** Boxes of a flowchart, or messages of a sequence diagram, as Mermaid draws them (good enough to write and check explanations). */
export function parseDiagram(source: string): ParsedDiagram {
  const lines = source.replace(/\r/g, "").split("\n").map((l) => l.replace(/%%.*$/, "").trim()).filter(Boolean);
  const head = lines[0] ?? "";
  if (/^sequenceDiagram/.test(head)) {
    const messages: string[] = [];
    for (const l of lines.slice(1)) {
      const m = l.match(/^[^:]+?(?:-{1,2}>>|-{1,2}>|-{1,2}x|-{1,2}\))[+-]?\s*[^:]+:\s*(.*)$/);
      if (m) messages.push(clean(m[1]));
    }
    return { kind: "sequence", nodes: [], messages };
  }
  if (!/^(flowchart|graph)\b/.test(head)) return { kind: "other", nodes: [], messages: [] };
  const nodes = new Map<string, string>();
  for (const raw of lines.slice(1)) {
    if (/^(style|classDef|class|click|linkStyle|direction)\b/.test(raw)) continue;
    if (/^subgraph\b/.test(raw) || raw === "end") continue;
    // edge labels (|text| or -- text -->) are not boxes
    const l = raw.replace(/\|[^|]*\|/g, " ").replace(/--\s[^-]*?\s-->/g, " --> ").replace(/-\.[^.>-][^.]*?\.->/g, " --> ").replace(/==\s[^=]*?\s==>/g, " --> ").replace(/:::\w+/g, "");
    for (const m of l.matchAll(SHAPE)) {
      const id = m[1];
      if (KEYWORDS.has(id)) continue;
      if (!nodes.has(id) || nodes.get(id) === id) nodes.set(id, clean(m[4] ?? m[3]) || id);
    }
    // bare ids joined by arrows: A --> B & C
    for (const part of l.replace(SHAPE, "$1").split(/\s*(?:<?[-=.]+>?|&)\s*/)) {
      const id = part.trim();
      if (/^[A-Za-z0-9_]+$/.test(id) && !KEYWORDS.has(id) && !nodes.has(id)) nodes.set(id, id);
    }
  }
  return { kind: "flow", nodes: [...nodes].map(([id, label]) => ({ id, label })), messages: [] };
}

/** What the page needs for one diagram: compact, so it can sit in a data attribute. */
export function explainPayload(n: DiagramNote): string {
  return JSON.stringify({ o: n.overview, b: n.boxes ?? {}, m: n.messages ?? [] });
}

/** Problems with one lesson's file against the diagrams now in its notes (missing, stale, unknown ids). */
export function checkNotes(file: LessonDiagramNotes, sources: string[]): { missing: string[]; stale: string[]; gaps: string[] } {
  const byHash = new Map(sources.map((s) => [diagramHash(s), parseDiagram(s)]));
  const have = new Map(file.diagrams.map((d) => [d.hash, d]));
  const missing: string[] = [];
  const gaps: string[] = [];
  for (const [hash, p] of byHash) {
    if (p.kind === "other") continue;
    const d = have.get(hash);
    if (!d) { missing.push(hash); continue; }
    if (!d.overview?.trim()) gaps.push(`${hash}: no overview`);
    if (p.kind === "flow") {
      for (const n of p.nodes) if (!d.boxes?.[n.id]?.trim()) gaps.push(`${hash}: box ${n.id} (${n.label})`);
      for (const id of Object.keys(d.boxes ?? {})) if (!p.nodes.some((n) => n.id === id)) gaps.push(`${hash}: unknown box id ${id}`);
    } else if ((d.messages?.length ?? 0) !== p.messages.length) gaps.push(`${hash}: ${d.messages?.length ?? 0} message explanations for ${p.messages.length} messages`);
  }
  const stale = file.diagrams.map((d) => d.hash).filter((h) => !byHash.has(h));
  return { missing, stale, gaps };
}

let all: Map<string, DiagramNote> | null = null;
/** every explanation file, by diagram hash (read once per build) */
export function diagramNotesByHash(dir = path.join(process.cwd(), "content/diagram-notes")): Map<string, DiagramNote> {
  if (all) return all;
  all = new Map();
  if (!fs.existsSync(dir)) return all;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    try {
      const file = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as LessonDiagramNotes;
      for (const d of file.diagrams ?? []) all.set(d.hash, d);
    } catch (e) {
      // a broken file only costs its own explanations (the glossary still shows); the check script reports it
      console.warn(`diagram-notes: skipped ${f}: ${(e as Error).message}`);
    }
  }
  return all;
}

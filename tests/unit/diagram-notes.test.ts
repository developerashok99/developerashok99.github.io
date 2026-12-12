import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkNotes, diagramHash, parseDiagram, type LessonDiagramNotes } from "../../src/lib/diagramNotes";

const ROOT = path.resolve(__dirname, "../..");

describe("diagram explanations", () => {
  it("identifies a diagram by its source, whatever the line endings and trailing spaces", () => {
    expect(diagramHash("flowchart LR\n  A --> B\n")).toBe(diagramHash("flowchart LR  \r\n  A --> B"));
    expect(diagramHash("flowchart LR\n  A --> B")).not.toBe(diagramHash("flowchart LR\n  A --> C"));
  });

  it("finds a flowchart's boxes with their labels, but not the labels on arrows", () => {
    const p = parseDiagram('flowchart TB\n  A["First<br/>box"] -->|"goes to"| B{Decide?}\n  B --> C((End)) & D\n  style A fill:#fff');
    expect(p.kind).toBe("flow");
    expect(p.nodes).toEqual([{ id: "A", label: "First box" }, { id: "B", label: "Decide?" }, { id: "C", label: "End" }, { id: "D", label: "D" }]);
  });

  it("doesn't take text written on an arrow (-.label.-> or == label ==>) for a box", () => {
    expect(parseDiagram("flowchart TB\n  App1[App] -.inherits.-> Domain[Domain]\n  A == yes ==> B").nodes.map((n) => n.id)).toEqual(["App1", "Domain", "A", "B"]);
  });

  it("keeps boxes whose ids look like direction words (BT, RL)", () => {
    expect(parseDiagram("flowchart LR\n  BT[Business team] --> RL[Rate limiting]").nodes.map((n) => n.id)).toEqual(["BT", "RL"]);
  });

  it("finds a sequence diagram's messages in order", () => {
    const p = parseDiagram("sequenceDiagram\n  participant A as Client\n  A->>B: request\n  B-->>A: reply\n  Note over A: not a message\n  B->>B: think");
    expect(p.messages).toEqual(["request", "reply", "think"]);
  });

  it("reports missing explanations, unknown boxes and diagrams that changed", () => {
    const src = "flowchart LR\n  A[One] --> B[Two]";
    const file: LessonDiagramNotes = { lesson: "x", diagrams: [{ hash: diagramHash(src), overview: "o", boxes: { A: "a", Z: "z" } }, { hash: "old123456789", overview: "o" }] };
    const r = checkNotes(file, [src, "flowchart LR\n  C --> D"]);
    expect(r.missing).toHaveLength(1);
    expect(r.stale).toEqual(["old123456789"]);
    expect(r.gaps).toEqual(expect.arrayContaining([expect.stringContaining("box B"), expect.stringContaining("unknown box id Z")]));
  });

  it("every written explanation file names only boxes and messages its diagrams really have", () => {
    const dir = path.join(ROOT, "content/diagram-notes");
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
      const file = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as LessonDiagramNotes;
      expect(file.lesson, f).toBe(f.replace(/\.json$/, ""));
      // the lesson's detailed notes and, where there is one, its Deep dive file
      const files = [path.join(ROOT, ".notes/detailed", f.replace(/\.json$/, ".md")), path.join(ROOT, "content/deep-dive", f.replace(/\.json$/, ".md"))].filter((x) => fs.existsSync(x));
      if (!files.length) continue;
      const sources = files.flatMap((x) => [...fs.readFileSync(x, "utf8").matchAll(/```mermaid\n([\s\S]*?)```/g)].map((m) => m[1]));
      // a diagram changed in the notes repo just loses its explanations (stale is allowed); wrong ids are mistakes
      const wrong = checkNotes(file, sources).gaps.filter((g) => /unknown box id|message explanations for/.test(g));
      expect(wrong, f).toEqual([]);
    }
  });
});

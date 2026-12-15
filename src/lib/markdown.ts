import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeStringify from "rehype-stringify";
import { visit, SKIP } from "unist-util-visit";
import { diagramHash, diagramNotesByHash, explainPayload } from "./diagramNotes";
import { createHighlighter, type Highlighter } from "shiki";
import type { Root as MdRoot, Code, Html } from "mdast";
import type { Root as HRoot, Element, ElementContent } from "hast";
import dataweave from "./dataweave.tmLanguage.json";
import { rewriteLink, type SourceKind } from "./links";

export interface TocItem {
  depth: number;
  text: string;
  id: string;
}
export interface RenderedDoc {
  html: string;
  toc: TocItem[];
  words: number;
  mermaid: number;
}

const LANGS = ["json", "sql", "xml", "yaml", "ini", "bash", "java", "javascript", "properties"] as const;
const ALIAS: Record<string, string> = { raml: "yaml", dw: "dataweave", txt: "text", sh: "bash", shell: "bash", js: "javascript", yml: "yaml" };

let highlighter: Promise<Highlighter> | null = null;
function getHighlighter() {
  highlighter ??= createHighlighter({
    themes: ["github-light-default", "github-dark-default"],
    langs: [...LANGS, { ...(dataweave as object), name: "dataweave" } as never],
  });
  return highlighter;
}

function textOf(node: ElementContent | HRoot): string {
  if (node.type === "text") return node.value;
  if ("children" in node) return (node.children as ElementContent[]).map(textOf).join("");
  return "";
}

function explainProps(source: string): Record<string, string> {
  const note = diagramNotesByHash().get(diagramHash(source));
  return note ? { "data-explain": explainPayload(note) } : {};
}

/** mdast: raw HTML in the notes is meant literally (e.g. "<your name>"), code blocks get Shiki, mermaid stays as source. */
function remarkBlocks(hl: Highlighter, counter: { mermaid: number }) {
  const loaded = new Set(hl.getLoadedLanguages());
  return (tree: MdRoot) => {
    visit(tree, (node, index, parent) => {
      if (node.type === "html" && parent && index != null) {
        parent.children[index] = { type: "text", value: (node as Html).value } as never;
        return SKIP;
      }
      if (node.type !== "code") return;
      const code = node as Code;
      const raw = (code.lang ?? "").toLowerCase();
      if (raw === "mermaid" && parent && index != null) {
        counter.mermaid++;
        // a node of its own: a "code" node would be wrapped in <pre>, and the diagram's controls aren't code
        parent.children[index] = {
          type: "mermaidBlock",
          data: {
            hName: "div",
            // the first diagram of a page is the target of the lessons' "Interactive diagrams" link
            hProperties: {
              className: ["mermaid-block"],
              "data-mermaid": "",
              ...(counter.mermaid === 1 ? { id: "first-diagram" } : {}),
              // our own human explanations for this diagram's boxes, when written (content/diagram-notes)
              ...explainProps(code.value),
            },
            hChildren: [{ type: "element", tagName: "pre", properties: { className: ["mermaid-src"] }, children: [{ type: "text", value: code.value }] }],
          },
        } as never;
        return SKIP;
      }
      const lang = ALIAS[raw] ?? raw;
      const use = loaded.has(lang) ? lang : "text";
      const hast = hl.codeToHast(code.value, { lang: use, themes: { light: "github-light-default", dark: "github-dark-default" }, defaultColor: false });
      const pre = hast.children[0] as Element;
      pre.properties = { ...pre.properties, tabIndex: 0 };
      const label = raw && raw !== "text" ? raw : "";
      code.data = {
        hName: "figure",
        hProperties: { className: ["code"] },
        hChildren: [
          {
            type: "element", tagName: "figcaption", properties: {},
            children: [
              { type: "element", tagName: "span", properties: { className: ["code-lang"] }, children: [{ type: "text", value: label }] },
              { type: "element", tagName: "button", properties: { type: "button", className: ["copy-btn"], "data-copy": "" }, children: [{ type: "text", value: "Copy" }] },
            ],
          },
          pre,
        ],
      };
    });
  };
}

/** YouTube and GitHub addresses: not linked from the site (the videos play inside it; the repos are not for members). */
export function isOffSiteSource(href: string): boolean {
  try {
    return /(^|\.)(youtube\.com|youtu\.be|github\.com|github\.io|githubusercontent\.com)$/i.test(new URL(href, "https://x.invalid").hostname);
  } catch {
    return false;
  }
}

/** hast: links, images, tables; collects the table of contents. */
function rehypeSite(kind: SourceKind, sid: string, base: string, known: Set<string>, toc: TocItem[]) {
  let tables = 0;
  let tips = 0;
  return (tree: HRoot) => {
    visit(tree, "element", (node: Element, index, parent) => {
      if (node.tagName === "a" && node.properties.href === "#tip" && typeof node.properties.title === "string" && parent && index != null) {
        // [word](#tip "reason"): a short reason shown on hover or tap (Steps pages; src/client/tips.ts)
        (parent.children as ElementContent[])[index] = tipElement(node.children as ElementContent[], node.properties.title, `tip-${sid}-${kind}-${++tips}`);
        return SKIP;
      } else if (node.tagName === "a" && typeof node.properties.href === "string" && !(node.properties.className as string[] | undefined)?.includes("anchor")) {
        const { href, external } = rewriteLink(node.properties.href, kind, sid, base, known);
        // members stay inside the app: links out to YouTube or GitHub become plain text
        if (external && isOffSiteSource(href) && parent && index != null) {
          (parent.children as ElementContent[]).splice(index, 1, ...(node.children as ElementContent[]));
          return index;
        }
        node.properties.href = href;
        if (external) {
          node.properties.target = "_blank";
          node.properties.rel = ["noopener", "noreferrer"];
          node.properties.className = ["ext"];
          node.children.push({ type: "element", tagName: "span", properties: { className: ["visually-hidden"], dataPagefindIgnore: "" }, children: [{ type: "text", value: " (opens in a new tab)" }] });
        }
      } else if (node.tagName === "img" && typeof node.properties.src === "string") {
        node.properties.src = rewriteLink(node.properties.src, kind, sid, base, known).href;
        node.properties.loading = "lazy";
        node.properties.decoding = "async";
      } else if (node.tagName === "table" && parent && index != null) {
        tables++;
        // header cells left blank in the notes still need an accessible name
        visit(node, "element", (cell: Element) => {
          if (cell.tagName === "th" && !textOf(cell).trim()) cell.children = [{ type: "element", tagName: "span", properties: { className: ["visually-hidden"] }, children: [{ type: "text", value: "(blank)" }] }];
        });
        const firstHead = textOf(node).trim().split(/\s+/).slice(0, 6).join(" ");
        (parent.children as ElementContent[])[index] = {
          type: "element", tagName: "div",
          properties: { className: ["table-wrap"], tabIndex: 0, role: "region", ariaLabel: `Table ${tables}: ${firstHead}` },
          children: [node],
        };
        return SKIP;
      } else if (node.tagName === "h1") {
        // the document title is the page itself; no anchor (keeps it out of search sub-results),
        // and it counts most when ranking search results
        delete node.properties.id;
        node.properties.dataPagefindWeight = "10";
      } else if ((node.tagName === "h2" || node.tagName === "h3") && typeof node.properties.id === "string") {
        const text = node.children.filter((c) => !(c.type === "element" && c.tagName === "a" && (c.properties.className as string[] | undefined)?.includes("anchor"))).map(textOf).join("").trim();
        toc.push({ depth: node.tagName === "h2" ? 2 : 3, text, id: node.properties.id });
      }
    });
  };
}

/** An underlined word with its reason in a tooltip: the button toggles it for touch and keyboard, hover shows it too. */
export function tipElement(term: ElementContent[], text: string, id: string): Element {
  return {
    type: "element", tagName: "span", properties: { className: ["tip"] },
    children: [
      { type: "element", tagName: "button", properties: { type: "button", className: ["tip__term"], ariaExpanded: "false", ariaDescribedBy: [id] }, children: term },
      { type: "element", tagName: "span", properties: { className: ["tip__body"], role: "tooltip", id }, children: [{ type: "text", value: text }] },
    ],
  };
}

/** quotes at the top of the class notes that say where the notes came from ("Sources:", "Video-verified:") */
export const ABOUT_QUOTE = /^(Sources|Video-verified)\s*:/i;

/** hast: folds the "where these notes came from" quotes under "About these notes", so the lesson starts at once.
 *  Only quotes before the first section heading; "Watch alongside" and other tips stay open. */
function rehypeAbout() {
  return (tree: HRoot) => {
    const kids = tree.children as ElementContent[];
    const firstH2 = kids.findIndex((n) => n.type === "element" && n.tagName === "h2");
    const end = firstH2 < 0 ? kids.length : firstH2;
    const picked: ElementContent[] = [];
    let at = -1;
    for (let i = 0; i < end; i++) {
      const n = kids[i];
      if (n.type === "element" && n.tagName === "blockquote" && ABOUT_QUOTE.test(textOf(n).trim())) {
        if (at < 0) at = i;
        picked.push(n);
      }
    }
    if (!picked.length) return;
    const details: Element = {
      type: "element", tagName: "details", properties: { className: ["notes-about"], dataPagefindIgnore: "" },
      children: [{ type: "element", tagName: "summary", properties: {}, children: [{ type: "text", value: "About these notes" }] }, ...picked],
    };
    tree.children = kids.flatMap((n, i) => (i === at ? [details] : picked.includes(n) ? [] : [n])) as HRoot["children"];
  };
}

const cache = new Map<string, Promise<RenderedDoc>>();

/** Renders a notes document (cached per source text and location, since several pages use the same document). */
export function renderMarkdown(source: string, opts: { kind: SourceKind; sid: string; base: string; known: Set<string> }): Promise<RenderedDoc> {
  const key = `${opts.kind}|${opts.sid}|${opts.base}|${source.length}|${source.slice(0, 200)}`;
  let hit = cache.get(key);
  if (!hit) {
    hit = render(source, opts);
    cache.set(key, hit);
  }
  return hit;
}

async function render(source: string, opts: { kind: SourceKind; sid: string; base: string; known: Set<string> }): Promise<RenderedDoc> {
  const hl = await getHighlighter();
  const toc: TocItem[] = [];
  const counter = { mermaid: 0 };
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(() => remarkBlocks(hl, counter))
    .use(remarkRehype)
    .use(rehypeSlug)
    .use(rehypeAutolinkHeadings, {
      behavior: "append",
      // a real, keyboard-reachable link; the browser script copies its URL when clicked
      properties: (el: Element) => ({ className: ["anchor"], ariaLabel: `Copy link to section: ${textOf(el).trim()}`, dataPagefindIgnore: "" }),
      content: { type: "text", value: "#" },
      test: ["h2", "h3", "h4"],
    })
    .use(() => rehypeSite(opts.kind, opts.sid, opts.base, opts.known, toc))
    .use(rehypeAbout)
    .use(rehypeStringify)
    .process(source);
  const plain = source.replace(/```[\s\S]*?```/g, " ").replace(/[#>*_`|[\]()-]/g, " ");
  return { html: String(file), toc, words: plain.split(/\s+/).filter(Boolean).length, mermaid: counter.mermaid };
}

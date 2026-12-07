/**
 * Blog blocks ↔ the rich text editor's document. Posts keep their typed blocks with inline markup
 * (schema/blog.ts: no HTML anywhere); the editor only changes how they are written.
 */
import { $createParagraphNode, $createTextNode, $getRoot, $getState, $isElementNode, $isLineBreakNode, $isTextNode, $setState, type ElementFormatType, type ElementNode, type LexicalNode, type TextFormatType } from "lexical";
import { $createHeadingNode, $createQuoteNode, $isHeadingNode, $isQuoteNode } from "@lexical/rich-text";
import { $createListItemNode, $createListNode, $isListItemNode, $isListNode, type ListNode } from "@lexical/list";
import { $createLinkNode, $isLinkNode } from "@lexical/link";
import { $createCodeNode, $isCodeNode } from "@lexical/code";
import { $createHorizontalRuleNode, $isHorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode";
import { inlineRuns, runsToInline, type BlogAlign, type BlogBlock, type InlineMark, type InlineRun } from "@arapoush/schema";
import { $createBlogBlockNode, $isBlogBlockNode, blockIdState, citeState } from "./richNodes";
import { newId } from "./lib";

const MARK_FORMAT: Record<InlineMark, TextFormatType> = { b: "bold", i: "italic", u: "underline", s: "strikethrough", mark: "highlight", code: "code", sup: "superscript", sub: "subscript" };
const MARKS = Object.keys(MARK_FORMAT) as InlineMark[];
const toFormat = (a?: BlogAlign): ElementFormatType => a ?? "";
const fromFormat = (f: ElementFormatType): BlogAlign | undefined => (f === "start" || f === "center" || f === "end" || f === "justify" ? f : undefined);

function $appendInline(parent: ElementNode, text: string) {
  let link = null as { url: string; node: ElementNode } | null;
  for (const r of inlineRuns(text)) {
    const t = $createTextNode(r.text);
    for (const m of r.marks) t.toggleFormat(MARK_FORMAT[m]);
    if (r.link) {
      if (link?.url !== r.link) {
        link = { url: r.link, node: $createLinkNode(r.link) };
        parent.append(link.node);
      }
      link.node.append(t);
    } else {
      link = null;
      parent.append(t);
    }
  }
}
function $runsOf(node: ElementNode, link?: string): InlineRun[] {
  const out: InlineRun[] = [];
  for (const c of node.getChildren()) {
    if ($isTextNode(c)) out.push({ text: c.getTextContent(), marks: MARKS.filter((m) => c.hasFormat(MARK_FORMAT[m])), link });
    else if ($isLineBreakNode(c)) out.push({ text: " ", marks: [], link });
    else if ($isLinkNode(c)) out.push(...$runsOf(c, c.getURL()));
    // A nested list inside a list item is its own items, not this item's text.
    else if ($isElementNode(c) && !$isListNode(c)) out.push(...$runsOf(c, link));
  }
  return out;
}
const $inlineOf = (node: ElementNode) => runsToInline($runsOf(node)).trim();
const withId = <T extends LexicalNode>(n: T, id: string) => $setState(n, blockIdState, id);

/** Replaces the editor's document with the blocks (inside editor.update). */
export function $loadBlocks(blocks: BlogBlock[]) {
  const root = $getRoot();
  root.clear();
  for (const b of blocks) {
    switch (b.kind) {
      case "p": {
        const p = withId($createParagraphNode(), b.id);
        p.setFormat(toFormat(b.align));
        $appendInline(p, b.text);
        root.append(p);
        break;
      }
      case "h": {
        const h = withId($createHeadingNode(`h${b.level}`), b.id);
        h.setFormat(toFormat(b.align));
        $appendInline(h, b.text);
        root.append(h);
        break;
      }
      case "quote": {
        const q = withId($createQuoteNode(), b.id);
        q.setFormat(toFormat(b.align));
        if (b.cite) $setState(q, citeState, b.cite);
        $appendInline(q, b.text);
        root.append(q);
        break;
      }
      case "list": {
        const type = b.ordered ? "number" : "bullet";
        const top = withId($createListNode(type), b.id);
        top.setFormat(toFormat(b.align));
        // A stack of lists by depth; a deeper item opens a list inside a list item of its own.
        const stack: ListNode[] = [top];
        b.items.forEach((text, i) => {
          const depth = Math.min(b.indent?.[i] ?? 0, stack.length, 3);
          while (stack.length > depth + 1) stack.pop();
          if (stack.length < depth + 1) {
            const holder = $createListItemNode();
            const sub = $createListNode(type);
            holder.append(sub);
            stack[stack.length - 1]!.append(holder);
            stack.push(sub);
          }
          const li = $createListItemNode();
          $appendInline(li, text);
          stack[stack.length - 1]!.append(li);
        });
        root.append(top);
        break;
      }
      case "code": {
        const c = withId($createCodeNode(b.lang || undefined), b.id);
        if (b.text) c.append($createTextNode(b.text));
        root.append(c);
        break;
      }
      case "hr":
        root.append($createHorizontalRuleNode());
        break;
      default:
        root.append($createBlogBlockNode(b));
    }
  }
  if (root.getChildrenSize() === 0 || !$isElementNode(root.getLastChild())) root.append($createParagraphNode());
}

/** Reads the editor's document back as blocks (inside editor.read). Empty paragraphs are spacing, not blocks. */
export function $readBlocks(): BlogBlock[] {
  const out: BlogBlock[] = [];
  const used = new Set<string>();
  const idOf = (n: LexicalNode) => {
    let id = $getState(n, blockIdState);
    // Pasted or split blocks share an id: the later one gets a new id.
    if (!/^[\w-]{1,40}$/.test(id) || used.has(id)) id = newId();
    used.add(id);
    return id;
  };
  for (const n of $getRoot().getChildren()) {
    if ($isHeadingNode(n)) {
      const text = $inlineOf(n);
      const tag = n.getTag();
      if (text) out.push({ id: idOf(n), kind: "h", level: tag === "h2" || tag === "h1" ? 2 : tag === "h3" ? 3 : 4, text, align: fromFormat(n.getFormatType()) });
    } else if ($isQuoteNode(n)) {
      const text = $inlineOf(n);
      const cite = $getState(n, citeState).trim();
      if (text) out.push({ id: idOf(n), kind: "quote", text, ...(cite ? { cite } : {}), align: fromFormat(n.getFormatType()) });
    } else if ($isListNode(n)) {
      const items: string[] = [];
      const indent: number[] = [];
      const walk = (list: ListNode, depth: number) => {
        for (const li of list.getChildren()) {
          if (!$isListItemNode(li)) continue;
          const nested = li.getChildren().filter($isListNode);
          const own = $inlineOf(li);
          if (own || !nested.length) {
            items.push(own);
            indent.push(Math.min(depth, 3));
          }
          nested.forEach((sub) => walk(sub, depth + 1));
        }
      };
      walk(n, 0);
      const keep = items.map((t, i) => [t, indent[i]!] as const).filter(([t]) => t);
      if (keep.length)
        out.push({
          id: idOf(n),
          kind: "list",
          ordered: n.getListType() === "number",
          items: keep.map(([t]) => t),
          ...(keep.some(([, d]) => d > 0) ? { indent: keep.map(([, d]) => d) } : {}),
          align: fromFormat(n.getFormatType()),
        });
    } else if ($isCodeNode(n)) {
      const text = n.getTextContent();
      const lang = n.getLanguage();
      if (text.trim()) out.push({ id: idOf(n), kind: "code", text, ...(lang && /^[\w+#.-]{1,30}$/.test(lang) ? { lang } : {}) });
    } else if ($isHorizontalRuleNode(n)) {
      out.push({ id: newId(), kind: "hr" });
    } else if ($isBlogBlockNode(n)) {
      const b = n.getBlock();
      out.push({ ...b, id: used.has(b.id) ? newId() : (used.add(b.id), b.id) });
    } else if ($isElementNode(n)) {
      const text = $inlineOf(n);
      if (text) out.push({ id: idOf(n), kind: "p", text, align: fromFormat(n.getFormatType()) });
    }
  }
  // Optional fields stay out of the JSON when unset.
  for (const b of out) if ("align" in b && b.align === undefined) delete b.align;
  return out;
}

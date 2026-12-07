"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $getState,
  $isElementNode,
  $isRangeSelection,
  $isRootOrShadowRoot,
  $setState,
  CAN_REDO_COMMAND,
  CAN_UNDO_COMMAND,
  COMMAND_PRIORITY_LOW,
  FORMAT_ELEMENT_COMMAND,
  FORMAT_TEXT_COMMAND,
  INDENT_CONTENT_COMMAND,
  OUTDENT_CONTENT_COMMAND,
  REDO_COMMAND,
  UNDO_COMMAND,
  type ElementFormatType,
  type ElementNode,
  type TextFormatType,
} from "lexical";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { TabIndentationPlugin } from "@lexical/react/LexicalTabIndentationPlugin";
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HorizontalRuleNode, INSERT_HORIZONTAL_RULE_COMMAND } from "@lexical/react/LexicalHorizontalRuleNode";
import { HorizontalRulePlugin } from "@lexical/react/LexicalHorizontalRulePlugin";
import { $createHeadingNode, $createQuoteNode, $isHeadingNode, $isQuoteNode, HeadingNode, QuoteNode } from "@lexical/rich-text";
import { $isListNode, INSERT_ORDERED_LIST_COMMAND, INSERT_UNORDERED_LIST_COMMAND, ListItemNode, ListNode, REMOVE_LIST_COMMAND } from "@lexical/list";
import { $isLinkNode, AutoLinkNode, LinkNode, TOGGLE_LINK_COMMAND } from "@lexical/link";
import { $createCodeNode, $isCodeNode, CodeNode } from "@lexical/code";
import { $setBlocksType } from "@lexical/selection";
import { $findMatchingParent, $getNearestNodeOfType, mergeRegister } from "@lexical/utils";
import { CODE, HEADING, INLINE_CODE, LINK, ORDERED_LIST, QUOTE, STRIKETHROUGH, BOLD_ITALIC_STAR, BOLD_STAR, ITALIC_STAR, HIGHLIGHT, UNORDERED_LIST, type Transformer } from "@lexical/markdown";
import { safeHref, type BlogBlock } from "@arapoush/schema";
import { $createBlogBlockNode, BlogBlockNode, citeState, type FieldBlock } from "./richNodes";
import { $loadBlocks, $readBlocks } from "./richConvert";
import { fresh } from "./BlockEditor";

const theme = {
  paragraph: "re-p",
  heading: { h1: "re-h2", h2: "re-h2", h3: "re-h3", h4: "re-h4", h5: "re-h4", h6: "re-h4" },
  quote: "re-quote",
  list: { ul: "re-ul", ol: "re-ol", listitem: "re-li", nested: { listitem: "re-li-nested" } },
  link: "re-link",
  code: "re-codeblock",
  hr: "re-hr",
  text: {
    bold: "re-b",
    italic: "re-i",
    underline: "re-u",
    strikethrough: "re-s",
    underlineStrikethrough: "re-us",
    code: "re-code",
    highlight: "re-mark",
    superscript: "re-sup",
    subscript: "re-sub",
  },
};
// Markdown as you type: "## " heading, "> " quote, "- " / "1. " lists, ``` code, **bold**, *italic*, ~~strike~~, `code`, ==highlight==.
const SHORTCUTS: Transformer[] = [HEADING, QUOTE, UNORDERED_LIST, ORDERED_LIST, CODE, INLINE_CODE, BOLD_ITALIC_STAR, BOLD_STAR, ITALIC_STAR, STRIKETHROUGH, HIGHLIGHT, LINK];

type BlockType = "p" | "h2" | "h3" | "h4" | "quote" | "code" | "bullet" | "number";
const BLOCK_LABEL: Record<Exclude<BlockType, "bullet" | "number">, string> = { p: "پاراگراف", h2: "سرتیتر ۲", h3: "سرتیتر ۳", h4: "سرتیتر ۴", quote: "نقل‌قول", code: "کد" };
const FORMATS: [TextFormatType, string, string, React.CSSProperties?][] = [
  ["bold", "پررنگ", "Ctrl+B", { fontWeight: 800 }],
  ["italic", "کج", "Ctrl+I", { fontStyle: "italic" }],
  ["underline", "زیرخط", "Ctrl+U", { textDecoration: "underline" }],
  ["strikethrough", "خط‌خورده", "", { textDecoration: "line-through" }],
  ["highlight", "هایلایت", "", { background: "#fff1b8", color: "#121821" }],
  ["code", "کد", "", { fontFamily: "ui-monospace, monospace" }],
  ["superscript", "بالانویس", ""],
  ["subscript", "زیرنویس", ""],
];
const ALIGN: [ElementFormatType, string][] = [
  ["", "مثل کل مقاله"],
  ["start", "راست‌چین"],
  ["center", "وسط‌چین"],
  ["end", "چپ‌چین"],
  ["justify", "تراز دو طرف"],
];
const INSERTS: [FieldBlock["kind"] | "hr", string][] = [
  ["image", "تصویر"],
  ["callout", "کادر نکته"],
  ["table", "جدول"],
  ["cta", "دعوت به اقدام"],
  ["hr", "جداکننده"],
];

type ToolState = { block: BlockType; formats: Set<TextFormatType>; align: ElementFormatType; link: string | null; cite: string | null; canUndo: boolean; canRedo: boolean };

/**
 * The article body as one rich text document (Lexical): headings, paragraphs, lists (nested), quotes,
 * code, dividers and inline formats, with images, callouts, tables and calls to action as editable
 * cards inside it. Reads and writes the post's blocks (richConvert.ts).
 */
export function RichEditor({ blocks, onChange, readOnly, textAlign = "start" }: { blocks: BlogBlock[]; onChange: (b: BlogBlock[]) => void; readOnly: boolean; textAlign?: "start" | "justify" }) {
  const initial = useRef(blocks);
  return (
    <LexicalComposer
      initialConfig={{
        namespace: "blog-body",
        theme,
        editable: !readOnly,
        nodes: [HeadingNode, QuoteNode, ListNode, ListItemNode, LinkNode, AutoLinkNode, CodeNode, HorizontalRuleNode, BlogBlockNode],
        onError: (e: Error) => console.error(e),
        editorState: () => $loadBlocks(initial.current),
      }}
    >
      <div className="re" data-align={textAlign}>
        {!readOnly && <Toolbar />}
        <RichTextPlugin
          contentEditable={<ContentEditable className="re-content" aria-label="متن مقاله" aria-placeholder="متن مقاله را بنویسید…" placeholder={<div className="re-placeholder">متن مقاله را بنویسید… (## برای سرتیتر، - برای فهرست، &gt; برای نقل‌قول)</div>} />}
          ErrorBoundary={LexicalErrorBoundary}
        />
        <HistoryPlugin />
        <ListPlugin />
        <LinkPlugin validateUrl={(u) => !!safeHref(u)} />
        <TabIndentationPlugin maxIndent={3} />
        <HorizontalRulePlugin />
        <MarkdownShortcutPlugin transformers={SHORTCUTS} />
        <Sync blocks={blocks} onChange={onChange} readOnly={readOnly} />
      </div>
    </LexicalComposer>
  );
}

/** Keeps the editor and the post's blocks in step: edits go out, outside changes (AI, language switch) come in. */
function Sync({ blocks, onChange, readOnly }: { blocks: BlogBlock[]; onChange: (b: BlogBlock[]) => void; readOnly: boolean }) {
  const [editor] = useLexicalComposerContext();
  const known = useRef(JSON.stringify(blocks));
  const last = useRef(blocks);
  useEffect(() => editor.setEditable(!readOnly), [editor, readOnly]);
  useEffect(() => {
    if (blocks === last.current) return;
    last.current = blocks;
    const json = JSON.stringify(blocks);
    if (json === known.current) return;
    known.current = json;
    editor.update(() => $loadBlocks(blocks));
  }, [blocks, editor]);
  return (
    <OnChangePlugin
      ignoreSelectionChange
      onChange={(state) => {
        const next = state.read($readBlocks);
        const json = JSON.stringify(next);
        if (json === known.current) return;
        known.current = json;
        last.current = next;
        onChange(next);
      }}
    />
  );
}

function $topBlock(sel: ReturnType<typeof $getSelection>): ElementNode | null {
  if (!$isRangeSelection(sel)) return null;
  const node = sel.anchor.getNode();
  const top = node.getKey() === "root" ? null : $findMatchingParent(node, (n) => { const p = n.getParent(); return p !== null && $isRootOrShadowRoot(p); });
  return top && $isElementNode(top) ? top : null;
}

function Toolbar() {
  const [editor] = useLexicalComposerContext();
  const [st, setSt] = useState<ToolState>({ block: "p", formats: new Set(), align: "", link: null, cite: null, canUndo: false, canRedo: false });
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  const refresh = useCallback(() => {
    const sel = $getSelection();
    if (!$isRangeSelection(sel)) return;
    const top = $topBlock(sel);
    const anchor = sel.anchor.getNode();
    let block: BlockType = "p";
    if ($isHeadingNode(top)) block = (top.getTag() === "h1" ? "h2" : ["h2", "h3"].includes(top.getTag()) ? top.getTag() : "h4") as BlockType;
    else if ($isQuoteNode(top)) block = "quote";
    else if ($isCodeNode(top)) block = "code";
    else if ($isListNode(top)) block = ($getNearestNodeOfType(anchor, ListNode) ?? top).getListType() === "number" ? "number" : "bullet";
    const linkNode = $findMatchingParent(anchor, $isLinkNode);
    // Read everything now: node methods only work inside this read.
    const next = {
      block,
      formats: new Set((["bold", "italic", "underline", "strikethrough", "highlight", "code", "superscript", "subscript"] as TextFormatType[]).filter((f) => sel.hasFormat(f))),
      align: top?.getFormatType() ?? "",
      link: linkNode && $isLinkNode(linkNode) ? linkNode.getURL() : null,
      cite: $isQuoteNode(top) ? $getState(top, citeState) : null,
    };
    setSt((s) => ({ ...s, ...next }));
  }, []);

  useEffect(
    () =>
      mergeRegister(
        editor.registerUpdateListener(({ editorState }) => editorState.read(refresh)),
        editor.registerCommand(CAN_UNDO_COMMAND, (v) => (setSt((s) => ({ ...s, canUndo: v })), false), COMMAND_PRIORITY_LOW),
        editor.registerCommand(CAN_REDO_COMMAND, (v) => (setSt((s) => ({ ...s, canRedo: v })), false), COMMAND_PRIORITY_LOW),
      ),
    [editor, refresh],
  );

  const setBlock = (t: BlockType) => {
    if (t === "bullet" || t === "number") {
      editor.dispatchCommand(st.block === t ? REMOVE_LIST_COMMAND : t === "bullet" ? INSERT_UNORDERED_LIST_COMMAND : INSERT_ORDERED_LIST_COMMAND, undefined);
      return;
    }
    if (st.block === "bullet" || st.block === "number") editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
    editor.update(() => {
      const sel = $getSelection();
      $setBlocksType(sel, () => (t === "p" ? $createParagraphNode() : t === "quote" ? $createQuoteNode() : t === "code" ? $createCodeNode() : $createHeadingNode(t)));
    });
  };
  const insert = (kind: FieldBlock["kind"] | "hr") => {
    if (kind === "hr") return editor.dispatchCommand(INSERT_HORIZONTAL_RULE_COMMAND, undefined);
    editor.update(() => {
      const node = $createBlogBlockNode(fresh(kind) as FieldBlock);
      const top = $topBlock($getSelection());
      if (top) {
        top.insertAfter(node);
        // An empty paragraph the card was added from goes away.
        if (top.getTextContentSize() === 0 && !$isListNode(top)) top.remove();
      } else $getRoot().append(node);
      if (!node.getNextSibling()) node.insertAfter($createParagraphNode());
    });
  };
  const applyLink = () => {
    const url = linkUrl.trim();
    if (url && !safeHref(url)) return;
    editor.dispatchCommand(TOGGLE_LINK_COMMAND, url ? { url, ...(safeHref(url)!.external ? { target: "_blank", rel: "noopener" } : {}) } : null);
    setLinkOpen(false);
  };
  const keep = (e: React.MouseEvent) => e.preventDefault();
  const linkBad = !!linkUrl.trim() && !safeHref(linkUrl);

  return (
    <div className="re-toolbar" role="toolbar" aria-label="ابزار ویرایش متن">
      <div className="re-group">
        <button type="button" className="btn sm ghost" onMouseDown={keep} onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)} disabled={!st.canUndo} title="Ctrl+Z">
          واگرد
        </button>
        <button type="button" className="btn sm ghost" onMouseDown={keep} onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)} disabled={!st.canRedo} title="Ctrl+Y">
          ازنو
        </button>
      </div>
      <div className="re-group">
        <label className="sr-only" htmlFor="re-block">
          نوع بند
        </label>
        <select id="re-block" value={st.block === "bullet" || st.block === "number" ? "p" : st.block} onChange={(e) => setBlock(e.target.value as BlockType)} aria-label="نوع بند">
          {(Object.keys(BLOCK_LABEL) as (keyof typeof BLOCK_LABEL)[]).map((k) => (
            <option key={k} value={k}>
              {BLOCK_LABEL[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="re-group">
        {FORMATS.map(([f, label, key, style]) => (
          <button key={f} type="button" className="btn sm ghost" aria-pressed={st.formats.has(f)} onMouseDown={keep} onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, f)} title={key || undefined} style={style}>
            {label}
          </button>
        ))}
        <button
          type="button"
          className="btn sm ghost"
          onMouseDown={keep}
          onClick={() =>
            editor.update(() => {
              const sel = $getSelection();
              if ($isRangeSelection(sel)) for (const f of st.formats) sel.formatText(f);
            })
          }
          disabled={st.formats.size === 0}
        >
          پاک کردن قالب
        </button>
      </div>
      <div className="re-group">
        <button
          type="button"
          className="btn sm ghost"
          aria-pressed={!!st.link}
          aria-expanded={linkOpen}
          onMouseDown={keep}
          onClick={() => {
            setLinkUrl(st.link ?? "");
            setLinkOpen((o) => !o);
          }}
        >
          پیوند
        </button>
        <button type="button" className="btn sm ghost" aria-pressed={st.block === "bullet"} onMouseDown={keep} onClick={() => setBlock("bullet")}>
          فهرست نقطه‌ای
        </button>
        <button type="button" className="btn sm ghost" aria-pressed={st.block === "number"} onMouseDown={keep} onClick={() => setBlock("number")}>
          فهرست شماره‌دار
        </button>
        <button type="button" className="btn sm ghost" onMouseDown={keep} onClick={() => editor.dispatchCommand(INDENT_CONTENT_COMMAND, undefined)} disabled={st.block !== "bullet" && st.block !== "number"} title="Tab">
          تورفتگی
        </button>
        <button type="button" className="btn sm ghost" onMouseDown={keep} onClick={() => editor.dispatchCommand(OUTDENT_CONTENT_COMMAND, undefined)} disabled={st.block !== "bullet" && st.block !== "number"} title="Shift+Tab">
          برگشت تورفتگی
        </button>
      </div>
      <div className="re-group">
        <label className="row small" style={{ gap: 4 }}>
          <span className="muted">چینش</span>
          <select value={st.align} onChange={(e) => editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, e.target.value as ElementFormatType)}>
            {ALIGN.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="row small" style={{ gap: 4 }}>
          <span className="muted">افزودن</span>
          <select
            value=""
            onChange={(e) => {
              if (e.target.value) insert(e.target.value as FieldBlock["kind"] | "hr");
              e.target.value = "";
            }}
          >
            <option value="">…</option>
            {INSERTS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      {linkOpen && (
        <div className="re-row">
          <label className="f" style={{ flex: 1 }}>
            <span>نشانی پیوند (برای حذف پیوند خالی بگذارید)</span>
            <input
              dir="ltr"
              autoFocus
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyLink();
                }
                if (e.key === "Escape") setLinkOpen(false);
              }}
              placeholder="/products/multi-layer-tube یا https://…"
              aria-invalid={linkBad}
            />
            {linkBad && <span className="small" style={{ color: "var(--bad)" }}>فقط نشانی‌های سایت (/…)، https://، mailto: و tel: پذیرفته می‌شوند.</span>}
          </label>
          <button type="button" className="btn sm" onClick={applyLink} disabled={linkBad}>
            {linkUrl.trim() ? "اعمال پیوند" : "حذف پیوند"}
          </button>
          <button type="button" className="btn sm ghost" onClick={() => setLinkOpen(false)}>
            بستن
          </button>
        </div>
      )}
      {st.cite !== null && (
        <div className="re-row">
          <label className="f" style={{ flex: 1 }}>
            <span>گوینده یا منبع نقل‌قول</span>
            <input
              value={st.cite}
              maxLength={200}
              onChange={(e) => {
                const v = e.target.value;
                setSt((s) => ({ ...s, cite: v }));
                editor.update(() => {
                  const top = $topBlock($getSelection());
                  if ($isQuoteNode(top)) $setState(top, citeState, v);
                });
              }}
            />
          </label>
        </div>
      )}
    </div>
  );
}

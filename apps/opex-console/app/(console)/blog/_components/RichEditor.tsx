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
import { ICONS, type IconName } from "./editorIcons";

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
// Text formats as SunEditor groups them: style, then script, then mark.
const FORMAT_GROUPS: [TextFormatType, IconName, string, string?][][] = [
  [
    ["bold", "bold", "پررنگ", "Ctrl+B"],
    ["underline", "underline", "زیرخط", "Ctrl+U"],
    ["italic", "italic", "کج", "Ctrl+I"],
    ["strikethrough", "strike", "خط‌خورده"],
  ],
  [
    ["subscript", "subscript", "زیرنویس"],
    ["superscript", "superscript", "بالانویس"],
  ],
  [
    ["highlight", "background_color", "هایلایت"],
    ["code", "code_view", "کد درون خط"],
  ],
];
// "start" is the right side in the Persian console.
const ALIGN: [ElementFormatType, string, IconName][] = [
  ["", "مثل کل مقاله", "align_justify"],
  ["start", "راست‌چین", "align_right"],
  ["center", "وسط‌چین", "align_center"],
  ["end", "چپ‌چین", "align_left"],
  ["justify", "تراز دو طرف", "align_justify"],
];
const INSERTS: [FieldBlock["kind"] | "hr", string, IconName][] = [
  ["image", "تصویر", "image"],
  ["table", "جدول", "table"],
  ["callout", "کادر نکته", "alert_outline"],
  ["cta", "دعوت به اقدام", "open_in_new"],
  ["hr", "خط جداکننده", "horizontal_line"],
];
// Undo, redo and indents point the way text runs; numbers in icons stay as they are.
const FLIP: ReadonlySet<IconName> = new Set(["undo", "redo", "indent", "outdent", "list_bulleted"]);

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
        <div className="re-body">
          <RichTextPlugin
            contentEditable={<ContentEditable className="re-content" aria-label="متن مقاله" aria-placeholder="متن مقاله را بنویسید…" placeholder={<div className="re-placeholder">متن مقاله را بنویسید… (## برای سرتیتر، - برای فهرست، &gt; برای نقل‌قول)</div>} />}
            ErrorBoundary={LexicalErrorBoundary}
          />
        </div>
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

const keep = (e: React.MouseEvent) => e.preventDefault();

function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="re-ico"
      data-flip={FLIP.has(name) || undefined}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}

/** One square icon button; its name shows as a tooltip on hover and keyboard focus. */
function ToolBtn({ icon, label, keys, pressed, disabled, onClick, expanded }: { icon: IconName; label: string; keys?: string; pressed?: boolean; disabled?: boolean; onClick: () => void; expanded?: boolean }) {
  return (
    <button
      type="button"
      className="re-btn"
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-keyshortcuts={keys?.replace("Ctrl", "Control")}
      data-tip={keys ? `${label} (${keys})` : label}
      disabled={disabled}
      onMouseDown={keep}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  );
}

/**
 * A toolbar drop-down (SunEditor's "select" buttons): a button with a caret that opens a list.
 * Arrow keys move between items, Escape closes and returns to the button, a click outside closes.
 */
function Menu({ label, tip, icon, text, wide, children }: { label: string; tip?: string; icon?: IconName; text?: string; wide?: boolean; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const viaKeys = useRef(false);
  const close = useCallback((focus = false) => {
    setOpen(false);
    if (focus) btn.current?.focus();
  }, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    if (viaKeys.current) box.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      close(true);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
    if (!items.length) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next]?.focus();
  };
  return (
    <div className="re-menu" ref={box} onKeyDown={onKey}>
      <button
        ref={btn}
        type="button"
        className={text ? "re-btn re-select" : "re-btn"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={text ? undefined : label}
        data-tip={tip ?? label}
        onMouseDown={keep}
        onClick={(e) => {
          viaKeys.current = e.detail === 0;
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            viaKeys.current = true;
            setOpen(true);
          }
        }}
      >
        {icon && <Icon name={icon} />}
        {text && (
          <span className="re-select-text">
            <span className="sr-only">{label}: </span>
            {text}
          </span>
        )}
        <span className="re-caret" aria-hidden="true">
          <Icon name="arrow_down" />
        </span>
      </button>
      {open && (
        <div className={wide ? "re-pop wide" : "re-pop"} role="menu" aria-label={label}>
          {children(() => close(true))}
        </div>
      )}
    </div>
  );
}

function Toolbar() {
  const [editor] = useLexicalComposerContext();
  const [st, setSt] = useState<ToolState>({ block: "p", formats: new Set(), align: "", link: null, cite: null, canUndo: false, canRedo: false });
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const linkBox = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!linkOpen) return;
    const away = (e: PointerEvent) => {
      if (!linkBox.current?.contains(e.target as Node)) setLinkOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [linkOpen]);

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
  const applyLink = (raw = linkUrl) => {
    const url = raw.trim();
    if (url && !safeHref(url)) return;
    editor.dispatchCommand(TOGGLE_LINK_COMMAND, url ? { url, ...(safeHref(url)!.external ? { target: "_blank", rel: "noopener" } : {}) } : null);
    setLinkOpen(false);
    editor.focus();
  };
  const linkBad = !!linkUrl.trim() && !safeHref(linkUrl);
  const inList = st.block === "bullet" || st.block === "number";
  const alignNow = ALIGN.find(([v]) => v === st.align) ?? ALIGN[0];

  return (
    <div className="re-toolbar" role="toolbar" aria-label="ابزار ویرایش متن">
      <div className="re-group">
        <ToolBtn icon="undo" label="واگرد" keys="Ctrl+Z" disabled={!st.canUndo} onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)} />
        <ToolBtn icon="redo" label="ازنو" keys="Ctrl+Y" disabled={!st.canRedo} onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)} />
      </div>
      <div className="re-group">
        <Menu label="قالب بند" text={inList ? "فهرست" : BLOCK_LABEL[st.block as keyof typeof BLOCK_LABEL]} wide>
          {(close) =>
            (Object.keys(BLOCK_LABEL) as (keyof typeof BLOCK_LABEL)[]).map((k) => (
              <button
                key={k}
                type="button"
                role="menuitemradio"
                aria-checked={st.block === k}
                className={`re-item re-fmt-${k}`}
                onMouseDown={keep}
                onClick={() => {
                  setBlock(k);
                  close();
                }}
              >
                {BLOCK_LABEL[k]}
              </button>
            ))
          }
        </Menu>
      </div>
      {FORMAT_GROUPS.map((group) => (
        <div className="re-group" key={group[0]![0]}>
          {group.map(([f, icon, label, keys]) => (
            <ToolBtn key={f} icon={icon} label={label} keys={keys} pressed={st.formats.has(f)} onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, f)} />
          ))}
        </div>
      ))}
      <div className="re-group">
        <ToolBtn
          icon="remove_format"
          label="پاک کردن قالب"
          disabled={st.formats.size === 0}
          onClick={() =>
            editor.update(() => {
              const sel = $getSelection();
              if ($isRangeSelection(sel)) for (const f of st.formats) sel.formatText(f);
            })
          }
        />
      </div>
      <div className="re-group">
        <ToolBtn icon="outdent" label="کاهش تورفتگی" keys="Shift+Tab" disabled={!inList} onClick={() => editor.dispatchCommand(OUTDENT_CONTENT_COMMAND, undefined)} />
        <ToolBtn icon="indent" label="افزایش تورفتگی" keys="Tab" disabled={!inList} onClick={() => editor.dispatchCommand(INDENT_CONTENT_COMMAND, undefined)} />
      </div>
      <div className="re-group">
        <Menu label="چینش" tip={`چینش: ${alignNow[1]}`} icon={alignNow[2]}>
          {(close) =>
            ALIGN.map(([v, l, icon]) => (
              <button
                key={v || "inherit"}
                type="button"
                role="menuitemradio"
                aria-checked={st.align === v}
                className="re-item"
                onMouseDown={keep}
                onClick={() => {
                  editor.dispatchCommand(FORMAT_ELEMENT_COMMAND, v);
                  close();
                }}
              >
                <Icon name={icon} />
                {l}
              </button>
            ))
          }
        </Menu>
        <ToolBtn icon="list_numbered" label="فهرست شماره‌دار" pressed={st.block === "number"} onClick={() => setBlock("number")} />
        <ToolBtn icon="list_bulleted" label="فهرست نقطه‌ای" pressed={st.block === "bullet"} onClick={() => setBlock("bullet")} />
        <ToolBtn icon="blockquote" label="نقل‌قول" pressed={st.block === "quote"} onClick={() => setBlock(st.block === "quote" ? "p" : "quote")} />
        <ToolBtn icon="code_block" label="بلوک کد" pressed={st.block === "code"} onClick={() => setBlock(st.block === "code" ? "p" : "code")} />
      </div>
      <div className="re-group">
        <div className="re-menu" ref={linkBox}>
          <ToolBtn
            icon="link"
            label={st.link ? "ویرایش پیوند" : "پیوند"}
            pressed={!!st.link}
            expanded={linkOpen}
            onClick={() => {
              setLinkUrl(st.link ?? "");
              setLinkOpen((o) => !o);
            }}
          />
          {linkOpen && (
            <div className="re-pop re-link-pop" role="group" aria-label="پیوند">
              <label className="f">
                <span>نشانی پیوند</span>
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
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn sm primary" onClick={() => applyLink()} disabled={linkBad || !linkUrl.trim()}>
                  {st.link ? "ذخیرهٔ پیوند" : "افزودن پیوند"}
                </button>
                <button type="button" className="btn sm ghost" onClick={() => setLinkOpen(false)}>
                  انصراف
                </button>
              </div>
            </div>
          )}
        </div>
        <ToolBtn icon="unlink" label="حذف پیوند" disabled={!st.link} onClick={() => applyLink("")} />
      </div>
      <div className="re-group">
        {INSERTS.map(([k, l, icon]) => (
          <ToolBtn key={k} icon={icon} label={`افزودن ${l}`} onClick={() => insert(k)} />
        ))}
      </div>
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

"use client";

import type { JSX } from "react";
import { $getNodeByKey, createState, DecoratorNode, type LexicalNode, type NodeKey, type SerializedLexicalNode, type Spread } from "lexical";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import type { BlogBlock } from "@arapoush/schema";
import { BlockFields, KIND_LABEL } from "./BlockEditor";

/** The block id a paragraph, heading, list, quote or code block came from (translations key on it). */
export const blockIdState = createState("blogId", { parse: (v) => (typeof v === "string" ? v : "") });
/** A quote's speaker or source. */
export const citeState = createState("blogCite", { parse: (v) => (typeof v === "string" ? v : "") });

/** Blocks that are not running text: edited with their own fields inside the rich text editor. */
export type FieldBlock = Extract<BlogBlock, { kind: "image" | "callout" | "table" | "cta" }>;
type SerializedBlogBlockNode = Spread<{ block: FieldBlock }, SerializedLexicalNode>;

export class BlogBlockNode extends DecoratorNode<JSX.Element> {
  __block: FieldBlock;
  static getType() {
    return "blog-block";
  }
  static clone(node: BlogBlockNode) {
    return new BlogBlockNode(node.__block, node.__key);
  }
  static importJSON(json: SerializedBlogBlockNode) {
    return $createBlogBlockNode(json.block);
  }
  constructor(block: FieldBlock, key?: NodeKey) {
    super(key);
    this.__block = block;
  }
  exportJSON(): SerializedBlogBlockNode {
    return { ...super.exportJSON(), type: "blog-block", version: 1, block: this.__block };
  }
  getBlock() {
    return this.getLatest().__block;
  }
  setBlock(block: FieldBlock) {
    this.getWritable().__block = block;
    return this;
  }
  createDOM() {
    const el = document.createElement("div");
    el.className = "re-block";
    el.contentEditable = "false";
    return el;
  }
  updateDOM() {
    return false;
  }
  isInline() {
    return false;
  }
  getTextContent() {
    return "\n\n";
  }
  decorate() {
    return <FieldBlockView nodeKey={this.__key} block={this.__block} />;
  }
}
export const $createBlogBlockNode = (block: FieldBlock) => new BlogBlockNode(block);
export const $isBlogBlockNode = (node: LexicalNode | null | undefined): node is BlogBlockNode => node instanceof BlogBlockNode;

/** The fields of one image, callout, table or call-to-action block, with remove and move buttons. */
function FieldBlockView({ nodeKey, block }: { nodeKey: NodeKey; block: FieldBlock }) {
  const [editor] = useLexicalComposerContext();
  const editable = editor.isEditable();
  const set = (b: BlogBlock) =>
    editor.update(() => {
      const n = $getNodeByKey(nodeKey);
      if ($isBlogBlockNode(n)) n.setBlock(b as FieldBlock);
    });
  const act = (what: "up" | "down" | "remove") =>
    editor.update(() => {
      const n = $getNodeByKey(nodeKey);
      if (!n) return;
      if (what === "remove") return void n.remove();
      const sib = what === "up" ? n.getPreviousSibling() : n.getNextSibling();
      if (!sib) return;
      if (what === "up") sib.insertBefore(n);
      else sib.insertAfter(n);
    });
  return (
    <div className="re-field-block" data-kind={block.kind}>
      <div className="be-tools">
        <span className="small muted">{KIND_LABEL[block.kind]}</span>
        {editable && (
          <span className="row" style={{ gap: 2 }}>
            <button type="button" className="btn sm ghost" onClick={() => act("up")} aria-label={`بردن ${KIND_LABEL[block.kind]} به بالا`}>
              ↑
            </button>
            <button type="button" className="btn sm ghost" onClick={() => act("down")} aria-label={`بردن ${KIND_LABEL[block.kind]} به پایین`}>
              ↓
            </button>
            <button type="button" className="btn sm ghost danger" onClick={() => act("remove")} aria-label={`حذف ${KIND_LABEL[block.kind]}`}>
              ×
            </button>
          </span>
        )}
      </div>
      <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <BlockFields b={block} onChange={set} />
      </fieldset>
    </div>
  );
}

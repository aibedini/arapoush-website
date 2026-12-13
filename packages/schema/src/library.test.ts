import { test } from "node:test";
import assert from "node:assert/strict";
import { contentType } from "./index.ts";
import { validate } from "./validate.ts";
import { LIBRARY_FIELD, LIBRARY_KEY, LOOK_PRESETS, SLIDE_TEMPLATES, libraryOf } from "./library.ts";
import { newBlock } from "./blocks.ts";

test("the library is a content type with the library schema", () => {
  const schema = contentType(LIBRARY_KEY)?.schema;
  assert.deepEqual(Object.keys(schema?.fields ?? {}), Object.keys(LIBRARY_FIELD.fields));
});

test("built-in slide templates, a saved block and the style presets pass the library schema", () => {
  const block = newBlock("cta", "cta-1");
  const data = {
    slides: SLIDE_TEMPLATES.map((t) => ({ id: t.id, name: t.name, slide: t.make(`s-${t.id}`) })),
    sections: [{ id: "promo", name: "Promo", section: { type: block.type, props: block.props, look: { background: "navy", ink: "light" } } }],
    styles: LOOK_PRESETS,
  };
  const r = validate(LIBRARY_FIELD, data);
  assert.deepEqual(r.issues, []);
});

test("libraryOf fills missing lists", () => {
  assert.deepEqual(libraryOf(undefined), { slides: [], sections: [], styles: [] });
});

test("an editor note passes the notes schema", async () => {
  const { NOTES_FIELD } = await import("./library.ts");
  const r = validate(NOTES_FIELD, { notes: [{ id: "n1", page: "about", section: "story", kind: "comment", text: "عکس را عوض کنیم", author: "Divan", at: "2026-12-13T04:00:00Z" }] });
  assert.deepEqual(r.issues, []);
});

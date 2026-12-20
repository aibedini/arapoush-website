import { test } from "node:test";
import assert from "node:assert/strict";
import { persianRules } from "./persianWriting.ts";

test("persian-writing rules: only for Persian text, on unless switched off, house rules last", () => {
  const on = persianRules("fa", "translate");
  assert.match(on, /Persian writing rules/);
  assert.match(on, /می‌باشد/);
  assert.match(on, /U\+200C/);
  assert.match(on, /website copy/);
  assert.equal(persianRules("en", "article"), "");
  assert.equal(persianRules("tr", "translate", { persian: true, notes: "x" }), "");
  assert.equal(persianRules("fa", "article", { persian: false, notes: "ignored" }), "");
  const notes = persianRules("fa", "seo", { persian: true, notes: " «تیوب» نه «تیوپ» " });
  assert.ok(notes.trimEnd().endsWith("«تیوب» نه «تیوپ»"));
  assert.match(notes, /keyphrase first/);
  // The rules must not themselves contain the dash they forbid, outside the quoted example.
  assert.equal(on.replace("(—, –)", "").match(/[—–]/g), null);
});

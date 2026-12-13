import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABOUT_SECTIONS, APPLICATIONS_SECTIONS, BLOG_PAGE_SECTIONS, CONTACT_SECTIONS, PRINTING_SECTIONS } from "@arapoush/schema";
import { lookColour, readLook } from "./look.ts";
import { normalizeLayout } from "./configurator/layout.ts";

test("a section look keeps only what the page can use", () => {
  assert.equal(readLook(undefined), undefined);
  assert.equal(readLook({ background: "url(x)", anchor: "!!", hideOn: ["tv"] }), undefined);
  assert.deepEqual(readLook({ background: "Navy", ink: "light", spaceBefore: "l", anchor: "Our Story", hideOn: ["mobile", "mobile"], hideLocales: ["tr", "de"], mobile: { spaceBefore: "none", spaceAfter: "huge" } }), {
    background: "navy",
    ink: "light",
    spaceBefore: "l",
    anchor: "ourstory",
    hideOn: ["mobile"],
    hideLocales: ["tr"],
    mobile: { spaceBefore: "none", spaceAfter: undefined },
  });
  assert.equal(readLook({ backgroundImage: { src: "javascript:alert(1)" } }), undefined);
});

test("background colours are tokens, hex or plain rgb/hsl only", () => {
  assert.equal(lookColour("navy"), "var(--navy)");
  assert.equal(lookColour("#0E2B46"), "#0e2b46");
  assert.equal(lookColour("rgb(10, 20, 30)"), "rgb(10, 20, 30)");
  assert.equal(lookColour("red;background:url(x)"), undefined);
  assert.equal(lookColour("var(--evil)"), undefined);
});

test("each page's default layout lists its built-in sections in page order", () => {
  const pages = { about: ABOUT_SECTIONS, printing: PRINTING_SECTIONS, applications: APPLICATIONS_SECTIONS, contact: CONTACT_SECTIONS, blog: BLOG_PAGE_SECTIONS };
  for (const [name, defs] of Object.entries(pages)) {
    const file = JSON.parse(readFileSync(new URL(`../content/${name}-layout.json`, import.meta.url), "utf8"));
    const keep = name === "blog" ? "list" : "hero";
    const l = normalizeLayout(file.sections, defs, { id: keep, type: keep, enabled: true }, 0, name === "blog");
    assert.deepEqual(l.map((s) => s.type), Object.keys(defs), name);
    assert.equal(l.find((s) => s.type === "closing")?.enabled, false, `${name}: closing starts hidden (footer only)`);
  }
});

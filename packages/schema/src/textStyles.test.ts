import { test } from "node:test";
import assert from "node:assert/strict";
import { readTextStyles, TEXT_STYLE_RUNNER, textStyleData, textStylePath, textStylePlan, textStyleRule } from "./textStyles.ts";

test("a style names the field without its language", () => {
  assert.equal(textStylePath("/hero/title@fa"), "/hero/title");
  assert.equal(textStylePath("/slides[id=a]/lead"), "/slides[id=a]/lead");
});

test("unsafe or empty styles are dropped", () => {
  const out = readTextStyles([
    { entry: "page.about", path: "/intro/title@fa", size: { desktop: 40, mobile: 9999 }, color: "red;}body{x" },
    { entry: "page.about", path: "/intro/title", color: "#123" }, // duplicate of the first
    { entry: "x</style>", path: "/a", color: "#fff" },
    { entry: "page.about", path: "/a", font: { fa: "vazir", en: "bad font" }, weight: 650 },
    { entry: "page.about", path: "/b" },
    { entry: "page.about", path: "/c[id=x]/t", color: "navy", weight: 700 },
  ]);
  assert.deepEqual(out, [
    { entry: "page.about", path: "/intro/title", size: { desktop: 40 } },
    { entry: "page.about", path: "/a", font: { fa: "vazir" } },
    { entry: "page.about", path: "/c[id=x]/t", weight: 700, color: "navy" },
  ]);
});

test("rules: desktop base, tablet and mobile sizes, colour tokens and uploaded fonts", () => {
  const fonts = { families: [{ key: "yekan", name: "Yekan", files: [{ src: "/media/ast_01ARZ3NDEKTSV4RRFFQ69G5FAV.woff2" }] }] };
  const css = textStyleRule("[data-ts=\"0\"]", { entry: "e", path: "/a", font: { fa: "yekan" }, size: { desktop: 48, tablet: 36, mobile: 28 }, color: "navy" }, "fa", fonts);
  assert.match(css, /^\[data-ts="0"\]\{font-family:"opex-yekan"/);
  assert.match(css, /font-size:48px!important/);
  assert.match(css, /color:var\(--navy\)!important/);
  assert.match(css, /@media \(max-width: 1099px\)\{\[data-ts="0"\]\{font-size:36px!important\}\}@media \(max-width: 767px\)\{\[data-ts="0"\]\{font-size:28px!important\}\}$/);
  // The English page keeps its own font (none chosen) and still gets the size.
  assert.doesNotMatch(textStyleRule("x", { entry: "e", path: "/a", font: { fa: "yekan" }, size: { desktop: 48 } }, "en", fonts), /font-family/);
});

test("plan: the text of the field in this language, numbered rules, fonts in use", () => {
  const data = { hero: { title: { fa: "سلام", en: "Hello" } }, tag: "OPEX" };
  const raw = [
    { entry: "page.home.hero", path: "/hero/title@fa", font: { fa: "my-font", en: "inter" }, color: "#fff" },
    { entry: "page.home.hero", path: "/missing", color: "#fff" },
    { entry: "page.home.hero", path: "/tag", size: { mobile: 12 } },
  ];
  const fa = textStylePlan(raw, "fa", () => data, undefined);
  assert.deepEqual(fa.targets, [[0, "سلام"], [1, "OPEX"]]);
  assert.deepEqual([...fa.fonts], ["my-font"]);
  const en = textStylePlan(raw, "en", () => data, undefined);
  assert.deepEqual(en.targets, [[0, "Hello"], [1, "OPEX"]]);
  assert.equal(en.fonts.size, 0);
  assert.equal(textStyleData(en.targets), '[[0,"Hello"],[1,"OPEX"]]');
  assert.doesNotMatch(textStyleData([[0, "</script><b>"]]), /<\/script>/);
  assert.doesNotThrow(() => new Function(TEXT_STYLE_RUNNER));
});

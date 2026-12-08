import { test } from "node:test";
import assert from "node:assert/strict";
import { buttonCss, isCssColour } from "./buttons.ts";
import { contentType } from "./index.ts";
import { validate } from "./validate.ts";

test("button colours become :root custom properties", () => {
  assert.equal(buttonCss(undefined), "");
  assert.equal(buttonCss({}), "");
  assert.equal(
    buttonCss({ secondary: { hoverBg: "#031d2f", hoverFg: "#fff" }, outlineLight: { border: "rgba(255, 255, 255, 0.5)" } }),
    ":root{--b-secondary-hover-bg:#031d2f;--b-secondary-hover-fg:#fff;--b-outline-light-border:rgba(255, 255, 255, 0.5)}",
  );
});

test("only plain colours reach the CSS", () => {
  for (const ok of ["#abc", "#aabbcc", "#aabbcc80", "rgb(1,2,3)", "rgba(1, 2, 3, .5)", "transparent"]) assert.ok(isCssColour(ok), ok);
  for (const bad of ["red;}body{display:none", "url(x)", "#ggg", "var(--x)", "", 3]) assert.ok(!isCssColour(bad), String(bad));
  assert.equal(buttonCss({ primary: { bg: "red}*{x:y" } }), "");
});

test("global.site accepts button colours", () => {
  const type = contentType("global.site")!;
  assert.ok(type.schema.fields.buttons);
  const r = validate(type.schema, { buttons: { primary: { bg: "#000000", hoverFg: "#ffffff" } } });
  assert.deepEqual(r.issues.filter((i) => i.path.startsWith("/buttons")), []);
});

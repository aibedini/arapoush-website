import { test } from "node:test";
import assert from "node:assert/strict";
import { LOADER_DEFAULTS, LOGO_MARK, loaderOf } from "./loader.ts";
import { contentType } from "./index.ts";
import { validate } from "./validate.ts";

test("the loader choice falls back to the cinematic logo on the home page", () => {
  assert.deepEqual(loaderOf(undefined), LOADER_DEFAULTS);
  assert.deepEqual(loaderOf({}), { style: "logo", scope: "home" });
  assert.deepEqual(loaderOf({ style: "minimal", scope: "all" }), { style: "minimal", scope: "all" });
  // Unknown values (an old or hand-edited entry) never break the page.
  assert.deepEqual(loaderOf({ style: "spin" as never, scope: "x" as never }), LOADER_DEFAULTS);
});

test("global.site accepts a loader choice and refuses unknown models", () => {
  const type = contentType("global.site")!;
  assert.ok(type.schema.fields.loader);
  const ok = validate(type.schema, { loader: { style: "extrusion", scope: "all" } });
  assert.deepEqual(ok.issues.filter((i) => i.path.startsWith("/loader")), []);
  const bad = validate(type.schema, { loader: { style: "spin" } });
  assert.ok(bad.issues.some((i) => i.path.startsWith("/loader")));
});

test("the logo mark's ring is 272° of its circle", () => {
  const len = (272 / 180) * Math.PI * LOGO_MARK.radius;
  assert.ok(Math.abs(len - LOGO_MARK.ringLength) < 0.5);
});

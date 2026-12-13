import { test } from "node:test";
import assert from "node:assert/strict";
import { contentType } from "./index.ts";
import { validate } from "./validate.ts";
import { LANDING_FIELD, LANDING_KEY, LANDING_TEMPLATES, LANDING_RESERVED, landingLive, landingsOf, newLanding, slugProblem, landingSlug } from "./landing.ts";

test("landing pages are a content type with the landing schema", () => {
  const schema = contentType(LANDING_KEY)?.schema;
  assert.deepEqual(Object.keys(schema?.fields ?? {}), Object.keys(LANDING_FIELD.fields));
});

test("every template makes a page that passes the schema", () => {
  const pages = LANDING_TEMPLATES.map((t, i) => newLanding(t.id, `p${i}`, `page-${i}`, "صفحهٔ تازه"));
  const r = validate(contentType(LANDING_KEY)!.schema, { pages });
  assert.deepEqual(r.issues, []);
  for (const p of pages) assert.equal(p.enabled, false, "new pages start unpublished");
});

test("slugs: pattern, length, reserved and taken", () => {
  assert.equal(slugProblem("spring-offer"), "");
  assert.notEqual(slugProblem(""), "");
  assert.notEqual(slugProblem("Spring"), "");
  assert.notEqual(slugProblem("a--b"), "");
  assert.notEqual(slugProblem("x".repeat(61)), "");
  for (const s of LANDING_RESERVED.filter((x) => /^[a-z0-9-]+$/.test(x))) assert.notEqual(slugProblem(s), "", s);
  assert.notEqual(slugProblem("fair", ["fair"]), "");
  assert.equal(landingSlug(" Spring Offer 2027! "), "spring-offer-2027");
  assert.equal(landingSlug("پیشنهاد"), "");
});

test("a page is live only when published, addressable and in the language", () => {
  const p = { ...newLanding("blank", "a", "fair", "x"), enabled: true };
  assert.equal(landingLive(p, "fa"), true);
  assert.equal(landingLive({ ...p, enabled: false }, "fa"), false);
  assert.equal(landingLive({ ...p, locales: ["en"] }, "fa"), false);
  assert.equal(landingLive({ ...p, slug: "about" }, "fa"), false);
  assert.deepEqual(landingsOf({ pages: [p, { id: 1 }] }).length, 1);
  assert.deepEqual(landingsOf(null), []);
});

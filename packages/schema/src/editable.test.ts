import { test } from "node:test";
import assert from "node:assert/strict";
import seed from "./generated/seed.json" with { type: "json" };
import { contentType } from "./index.ts";
import { editableLeaves } from "./editable.ts";

const S = seed as Record<string, unknown>;
const leaves = (key: string, locale = "fa", unlocked = false) => editableLeaves(contentType(key)!.schema, S[key], locale, { unlocked });

test("plain-text fields (phones, emails) and numbers are editable, not only localized copy", () => {
  const site = leaves("global.site");
  assert.ok(site.texts.some(([p]) => p === "/contact/phone"));
  assert.ok(site.texts.some(([p, v]) => p === "/nav/items[0]/label@fa" && v === "خانه"));
  assert.ok(site.images.some(([p, src]) => p === "/images/logo" && src === "/images/logo.png"));
  const partners = leaves("page.home.partners");
  assert.ok(partners.numbers.length + partners.texts.filter(([p]) => p.includes("/stats[")).length > 0);
});

test("ids, links and image sizes are never offered as page text", () => {
  for (const t of ["global.site", "page.contact", "product.tube.catalogue", "page.printing"]) {
    const l = leaves(t);
    assert.ok(!l.texts.some(([p]) => /\/(id|key|slug|href|url)(@|$)/.test(p)), t);
    assert.ok(!l.numbers.some(([p]) => /\/(width|height)$/.test(p)), t);
  }
});

test("locked texts and numbers are left out unless the editor is a super admin", () => {
  const eff = leaves("product.effervescent.page");
  const effAll = leaves("product.effervescent.page", "fa", true);
  assert.ok(effAll.numbers.length > eff.numbers.length);
  // Locked images stay listed, so the console can say why they cannot be replaced.
  assert.equal(eff.images.length, effAll.images.length);
});

test("other locales read their own strings", () => {
  const en = leaves("global.site", "en");
  assert.ok(en.texts.some(([p, v]) => p === "/nav/items[0]/label@en" && v === "Home"));
});

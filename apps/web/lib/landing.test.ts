import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { LANDING_RESERVED, LANDING_SECTIONS, LANDING_TEMPLATES, newLanding } from "@arapoush/schema";
import { normalizeLayout } from "./configurator/layout.ts";

test("every first path segment the site uses is reserved for landing pages", () => {
  const dirs = readdirSync(new URL("../app/[locale]/", import.meta.url), { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("[") && !d.name.startsWith("("))
    .map((d) => d.name);
  for (const d of dirs) assert.ok((LANDING_RESERVED as readonly string[]).includes(d), `${d} is not in LANDING_RESERVED`);
});

test("a template page renders its hero first and keeps every section", () => {
  for (const t of LANDING_TEMPLATES) {
    const p = newLanding(t.id, "x", "fair", "نمایشگاه");
    const out = normalizeLayout(p.layout!.sections!, LANDING_SECTIONS, { id: "hero", type: "hero", enabled: true }, 0);
    assert.equal(out[0]?.type, "hero", t.id);
    assert.equal(out.length, p.layout!.sections!.length, t.id);
  }
  // A page whose hero was removed by hand gets it back on top.
  assert.equal(normalizeLayout([{ id: "a", type: "cta", enabled: true }], LANDING_SECTIONS, { id: "hero", type: "hero", enabled: true }, 0)[0]?.type, "hero");
});

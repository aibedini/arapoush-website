import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EFF_DEFAULT_PARTS, effParts, effSceneContent } from "./effervescent.ts";

const file = JSON.parse(readFileSync(new URL("../../../apps/web/content/products/effervescent-tube.json", import.meta.url), "utf8"));

test("the site's default parts are the ones the scene drew before (E3)", () => {
  const strip = (l: unknown[]) => effParts(l, "spiral").map(({ id, kind, gap, color }) => ({ id, kind, gap, color }));
  assert.deepEqual(strip(file.assembly.parts), strip(EFF_DEFAULT_PARTS));
  assert.deepEqual(strip([]), strip(EFF_DEFAULT_PARTS), "an empty list keeps the drawn parts");
});

test("parts: hidden, unknown, duplicate and other-variant pieces are dropped; values are clamped", () => {
  const raw = [
    { id: "cap", kind: "cap", gap: 500, color: "red" },
    { id: "cap", kind: "ring" },
    { id: "x", kind: "spring" },
    { id: "r", kind: "ring", enabled: false },
    { id: "only-plain", kind: "ring", variants: ["plain"], color: "#AABBCC" },
    { id: "m", kind: "model" },
  ];
  assert.deepEqual(effParts(raw, "spiral"), [{ id: "cap", kind: "cap", gap: 200 }]);
  assert.deepEqual(effParts(raw, "plain").map((p) => [p.id, p.color]), [["cap", undefined], ["only-plain", "#AABBCC"]]);
});

test("scene content: drawn defaults when the art is empty; studio models resolved by id", () => {
  const c = effSceneContent({ assembly: { parts: [{ id: "s", kind: "model", part: "seal", gap: 5 }] } }, (id) => (id === "seal" ? { kind: "insert", src: "/m.glb", axis: "+Y", anchorMm: [0, 0, 0] } : undefined), "/logo.png");
  assert.equal(c.word, "ARAPOUSH");
  assert.equal(c.logo, "/logo.png");
  assert.equal(c.sleeve, undefined);
  assert.equal(c.parts.spiral[0]?.mount?.src, "/m.glb");
});

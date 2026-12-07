import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EFF_DEFAULT_PARTS, effCapModel, effParts, effSceneContent } from "./effervescent.ts";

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

test("cap model (E5): a site GLB path, a sane diameter and known variants, or nothing", () => {
  assert.deepEqual(effCapModel({ src: "/models/eff/cap27.glb", diameter: 27, variants: ["spiral", "x"] }), { src: "/models/eff/cap27.glb", diameter: 27, variants: ["spiral"] });
  assert.equal(effCapModel({ src: "https://evil.example/cap.glb" }), undefined);
  assert.equal(effCapModel({ src: "/models/../api/x.glb" }), undefined);
  assert.equal(effCapModel({ src: "/images/cap.png" }), undefined, "a model, not an image");
  assert.deepEqual(effCapModel({ src: "/media/ast_01KB0000000000000000000000.glb", diameter: 500 }), { src: "/media/ast_01KB0000000000000000000000.glb", diameter: 27, variants: ["spiral", "plain"] });
  const file = JSON.parse(readFileSync(new URL("../../../apps/web/content/products/effervescent-tube.json", import.meta.url), "utf8"));
  assert.deepEqual(effSceneContent(file, () => undefined).capModel, { src: "/models/eff/cap27.glb", diameter: 27, variants: ["spiral"] }, "the shipped cap reaches the scene");
});

test("stage (E4, E6): defaults, clamping, whole tablet counts; every number has a console slider", async () => {
  const { EFF_DEFAULT_STAGE, EFF_STAGE_RANGES, effStage, effFields } = await import("./effervescent.ts");
  assert.deepEqual(effStage(undefined), EFF_DEFAULT_STAGE);
  const s = effStage({ glass: false, glassHeight: 999, tubeScale: 10, tubeX: -12, tabletCount: 3.6, tabletColor: "red" });
  assert.equal(s.glass, false);
  assert.equal(s.glassHeight, EFF_STAGE_RANGES.glassHeight.max);
  assert.equal(s.tubeScale, EFF_STAGE_RANGES.tubeScale.min);
  assert.equal(s.tubeX, -12);
  assert.equal(s.tabletCount, 4);
  assert.equal(s.tabletColor, EFF_DEFAULT_STAGE.tabletColor);
  const fields = effFields().stage.fields;
  for (const [k, r] of Object.entries(EFF_STAGE_RANGES)) {
    const f = fields[k];
    assert.ok(f && f.kind === "number" && f.slider && f.min === r.min && f.max === r.max, `${k} is a slider with the stage's range`);
    const d = EFF_DEFAULT_STAGE[k as keyof typeof EFF_DEFAULT_STAGE] as number;
    assert.ok(d >= r.min && d <= r.max, `${k} default is in range`);
  }
});

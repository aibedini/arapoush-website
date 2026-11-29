import { test } from "node:test";
import assert from "node:assert/strict";
import type { Slide } from "@arapoush/schema";
import { sliderCss } from "../components/sections/hero/sliderCss.ts";

// S6: the slider's stylesheet is written raw into the page, so content that skipped validation
// (an old revision, a hand-edited snapshot) must still never close the <style> element.
test("slider CSS keeps free text out of the stylesheet", () => {
  const evil = "x}</style><script>alert(1)</script>";
  const slide = {
    key: "s1",
    enabled: true,
    copy: { align: evil, color: evil },
    background: { color: evil, overlay: evil, video: `/media/a.mp4"]{}</style>` },
    layers: [{ key: "l1", kind: "text", align: evil, color: evil, background: evil, font: evil }],
  } as unknown as Slide;
  const css = sliderCss([slide], undefined, "hero");
  assert.ok(!css.includes("<"), css);
  assert.ok(!css.includes("alert"), css);
  const ok = sliderCss([{ key: "s1", enabled: true, copy: { align: "center" }, layers: [] } as unknown as Slide], undefined, "hero");
  assert.match(ok, /text-align:center;align-items:center/);
});

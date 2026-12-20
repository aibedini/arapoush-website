import { test } from "node:test";
import assert from "node:assert/strict";
import { ai as engines, jsonText, outputBudget } from "../ai/engine.ts";
import type { TextAi } from "../ai/settings.ts";
import { clampText, engine, splitSegments, splitText } from "./ai.ts";

const log = { warn: () => {} };
const deepseek: TextAi = { provider: "deepseek", apiKey: "sk-test", model: "deepseek-flash", source: "settings" };

test("long texts are split at sentence ends and joined back", () => {
  const s = Array.from({ length: 30 }, (_, i) => `جملهٔ شمارهٔ ${i} دربارهٔ تیوب چندلایه است.`).join(" ");
  const parts = splitText(s, 200);
  assert.ok(parts.length > 1);
  for (const p of parts) {
    assert.ok(p.text.length <= 200, "each part fits");
    assert.ok(p.text.endsWith("."), "no sentence is cut in the middle");
  }
  assert.equal(parts.map((p) => p.text + p.gap).join(""), s, "nothing is lost");
  // A Persian question mark and a line break are sentence ends too.
  assert.deepEqual(
    splitText("چرا تیوب؟ چون سبک است.\nخط دوم.", 12).map((p) => p.text),
    ["چرا تیوب؟", "چون سبک است.", "خط دوم."],
  );
  // One sentence longer than the size stays whole.
  assert.equal(splitText("a".repeat(50), 10).length, 1);

  const { segments, join } = splitSegments([{ key: "body.x.text", text: s, max: 5000 }, { key: "title", text: "کوتاه" }], 200);
  assert.ok(segments.length > 2 && segments.every((x) => x.key === "title" || x.key.startsWith("body.x.text~part")));
  const m = join(new Map(segments.map((x) => [x.key, x.text.toUpperCase()])));
  assert.deepEqual([...m.keys()].sort(), ["body.x.text", "title"]);
  assert.equal(m.get("body.x.text"), s.toUpperCase());
  // A missing part leaves the whole text untranslated.
  const half = new Map(segments.slice(1).map((x) => [x.key, x.text]));
  assert.equal(join(half).has("body.x.text"), false);
});

test("translations are kept within the field's limit", () => {
  const t = "First sentence here. Second sentence is longer than the rest of it. Third.";
  assert.equal(clampText(t, 200), t);
  assert.equal(clampText(t, 40), "First sentence here.");
  assert.ok(clampText("word ".repeat(40), 23).length <= 23);
  assert.equal(clampText("کلمه ".repeat(10).trim(), 12), "کلمه کلمه");
});

test("JSON answers: code fences and extra lines are tolerated, blank answers retried; DeepSeek gets room to think", () => {
  assert.deepEqual(jsonText('```json\n{"ok": true}\n```'), { ok: true });
  assert.deepEqual(jsonText('Here it is:\n{"a": {"b": 1}}'), { a: { b: 1 } });
  assert.throws(() => jsonText("   "), /blank/);
  assert.equal(outputBudget("deepseek", 8000, false), 8000);
  assert.equal(outputBudget("deepseek", 32000, true), 56000);
  assert.equal(outputBudget("openai", 64000, false), 32000);
});

test("translation: long paragraphs go in parts, over-long excerpts are shortened, then cut", async () => {
  const real = engines.json;
  const asked: { system: string; keys: string[] }[] = [];
  engines.json = (async (_ai: unknown, _log: unknown, o: { system: string; user: string }) => {
    const { segments } = JSON.parse(o.user.slice(o.user.indexOf("{"))) as { segments: { key: string; text: string; max?: number }[] };
    asked.push({ system: o.system, keys: segments.map((s) => s.key) });
    // The "translator" doubles each text; the "shortener" keeps the first sentence.
    if (o.system.startsWith("You shorten")) return { segments: segments.map((s) => ({ key: s.key, text: s.key === "stubborn" ? s.text : s.text.split(". ")[0] + "." })) };
    return { segments: segments.map((s) => ({ key: s.key, text: `${s.text} ${s.text}` })) };
  }) as typeof engines.json;
  try {
    const para = Array.from({ length: 80 }, (_, i) => `Sentence ${i} about tubes.`).join(" ");
    const excerpt = "Short answer first. " + "x".repeat(400) + ".";
    const out = await engine.translate(deepseek, log, {
      from: "fa",
      targets: [
        {
          to: "en",
          segments: [
            { key: "excerpt", text: excerpt, max: 600 },
            { key: "body.p1.text", text: para, max: 5000 },
            { key: "stubborn", text: "One. Two two two. Three three three three.", max: 30 },
          ],
        },
      ],
    });
    const en = out.get("en")!;
    assert.equal(en.get("excerpt"), "Short answer first.", "an over-long excerpt was shortened by the model");
    assert.ok(en.get("excerpt")!.length <= 600);
    assert.ok([...en.get("stubborn")!].length <= 30, "what the model could not shorten is cut");
    const body = en.get("body.p1.text")!;
    assert.equal(body.match(/Sentence 0 /g)?.length, 2, "every part came back and was joined");
    assert.equal(body.match(/Sentence 79 /g)?.length, 2);
    assert.ok(asked.some((a) => a.keys.some((k) => k.startsWith("body.p1.text~part"))), "the long paragraph went in parts");
    assert.ok(![...en.keys()].some((k) => k.includes("~part")), "parts never reach the content");
    assert.ok(!asked.some((a) => a.system.includes("Persian writing rules")), "English targets get no Persian rules");

    // Into Persian, translating and shortening follow the persian-writing rules.
    asked.length = 0;
    await engine.translate(deepseek, log, { from: "en", targets: [{ to: "fa", segments: [{ key: "stubborn", text: "One. Two two two. Three three three three.", max: 30 }] }] });
    assert.ok(asked.length >= 2 && asked.every((a) => a.system.includes("Persian writing rules")));
    asked.length = 0;
    await engine.translate({ ...deepseek, writing: { persian: false, notes: "" } }, log, { from: "en", targets: [{ to: "fa", segments: [{ key: "a", text: "Hello." }] }] });
    assert.ok(!asked.some((a) => a.system.includes("Persian writing rules")), "switched off in the settings");
  } finally {
    engines.json = real;
  }
});

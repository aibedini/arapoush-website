import { test } from "node:test";
import assert from "node:assert/strict";
import { testApp, signIn, as } from "../testing.ts";
import { ai as engine } from "./engine.ts";
import { costOf, recordUsage } from "./credit.ts";
import { engine as translator } from "../translate/ai.ts";
import { COMMANDS } from "../commands.ts";

test("AI credit: prices per model", () => {
  // Claude Opus 5.5: $4 in, $20 out per million tokens.
  assert.equal(costOf({ provider: "anthropic", model: "claude-opus-5-5", input: 1_000_000, output: 100_000 }), 6);
  assert.equal(costOf({ provider: "deepseek", model: "deepseek-flash", input: 1_000_000, output: 1_000_000 }), 1.5);
  assert.equal(costOf({ provider: "openai", model: "gpt-image-2", images: 2 }), 0.5);
  // An unknown model is charged like a large one, never as free.
  assert.ok(costOf({ provider: "openai", model: "brand-new-model", input: 1_000_000 }) >= 5);
});

test("AI credit: every job is booked; at zero the tools answer AI_CREDIT_EXHAUSTED; the dashboard shows it", async () => {
  const real = { ...engine };
  const realTranslate = translator.translate;
  // Fake services that report what a real answer would have cost.
  engine.json = (async (ai: { provider: string; model: string }) => {
    recordUsage({ provider: ai.provider, model: ai.model, input: 500_000, output: 100_000 });
    return { slugEnglish: "a-b", keyphrase: "k", keywords: ["a"], tags: ["t"], seoTitle: "s", seoDescription: "d", excerpt: "e", ok: true };
  }) as typeof engine.json;
  translator.translate = async (ai, _log, job) => {
    recordUsage({ provider: ai.provider, model: ai.model, input: 200_000, output: 200_000 });
    return new Map(job.targets.map((tg) => [tg.to, new Map(tg.segments.map((s) => [s.key, `${s.text} (${tg.to})`]))]));
  };
  const t = await testApp({ ANTHROPIC_API_KEY: "sk-test" }, { seed: true });
  try {
    const admin = await signIn(t.app, t);
    const req = (method: string, url: string, payload?: unknown) => t.app.inject({ method: method as "GET", url, headers: as(admin), payload: payload as object });

    // No top-up yet: unlimited, but usage is counted.
    let c = (await req("GET", "/v1/manage/ai/credit")).json();
    assert.equal(c.state, "unlimited");
    assert.equal((await req("POST", "/v1/manage/blog/ai/suggest", { locale: "fa", title: "x" })).statusCode, 200);
    c = (await req("GET", "/v1/manage/ai/credit")).json();
    // Claude Opus 5.5 (the server key's default): 0.5M × $4 + 0.1M × $20 = $4.
    assert.equal(c.spentUsd, 4);
    assert.equal(c.byFeature[0].feature, "blog.suggest");

    // A $5 top-up turns the limit on: the balance is $5 − $4 = $1.
    await COMMANDS["ai-credit:topup"]!(t, ["5", "first", "charge"]);
    c = (await req("GET", "/v1/manage/ai/credit")).json();
    assert.equal(c.enforced, true);
    assert.equal(c.balanceUsd, 1);
    assert.equal(c.state, "low");
    // Translation is booked too ($0.8 + $4 = $4.8): the job that starts with $1 left runs and goes below zero.
    const tr = await req("POST", "/v1/manage/translate/entries/page.about", { from: "fa", to: ["en"], mode: "all" });
    assert.equal(tr.statusCode, 200, tr.body);
    c = (await req("GET", "/v1/manage/ai/credit")).json();
    assert.ok(c.balanceUsd < 0);
    assert.equal(c.state, "exhausted");
    assert.equal(c.recent[0].feature, "translate");

    // Now every AI tool refuses with a clear error.
    const refused = await req("POST", "/v1/manage/blog/ai/suggest", { locale: "fa", title: "x" });
    assert.equal(refused.statusCode, 402);
    assert.equal(refused.json().code, "AI_CREDIT_EXHAUSTED");
    assert.ok(refused.json().balanceUsd < 0);
    assert.equal((await req("POST", "/v1/manage/translate/entries/page.about", { from: "fa", to: ["en"], mode: "all" })).json().code, "AI_CREDIT_EXHAUSTED");
    // The key test still runs (it costs a few tokens and tells the admin the key works).
    assert.equal((await req("POST", "/v1/manage/ai/test")).json().ok, true);

    // Another top-up opens it again; a viewer sees the balance but nobody can add credit from the console.
    await COMMANDS["ai-credit:topup"]!(t, ["50"]);
    assert.equal((await req("POST", "/v1/manage/blog/ai/suggest", { locale: "fa", title: "x" })).statusCode, 200);
    const viewer = await signIn(t.app, t, "viewer");
    assert.equal((await t.app.inject({ method: "GET", url: "/v1/manage/ai/credit", headers: as(viewer) })).statusCode, 200);
    assert.equal(t.app.routeList.some((r) => r.url.startsWith("/v1/manage/ai/credit") && r.method !== "GET"), false);

    // The limit can be switched off from the server only.
    await COMMANDS["ai-credit:limit"]!(t, ["off"]);
    assert.equal((await req("GET", "/v1/manage/ai/credit")).json().state, "unlimited");
  } finally {
    Object.assign(engine, real);
    translator.translate = realTranslate;
    await t.close();
  }
});

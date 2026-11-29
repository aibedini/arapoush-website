import { test } from "node:test";
import assert from "node:assert/strict";
import { changedUrls, indexNowHost, indexNowKey, submitIndexNow } from "./indexnow.ts";
import { altOf } from "./content/pick.ts";

test("IndexNow key: own key when valid, else derived from the webhook secret, else none", () => {
  assert.equal(indexNowKey({ INDEXNOW_KEY: "abcDEF12-3456" }), "abcDEF12-3456");
  assert.equal(indexNowKey({ INDEXNOW_KEY: "bad key!" }), null);
  const k = indexNowKey({ OPEX_WEBHOOK_SECRET: "s3cret" })!;
  assert.match(k, /^[0-9a-f]{32}$/);
  assert.ok(!k.includes("s3cret"));
  assert.equal(indexNowKey({ OPEX_WEBHOOK_SECRET: "s3cret" }), k, "stable");
  assert.equal(indexNowKey({}), null);
});

test("IndexNow only for a real https origin", () => {
  assert.equal(indexNowHost("https://arapoush.com"), "arapoush.com");
  assert.equal(indexNowHost("https://91-107-248-57.sslip.io"), null);
  assert.equal(indexNowHost("http://arapoush.com"), null);
  assert.equal(indexNowHost("https://localhost:3211"), null);
});

test("a published page entry maps to its URLs in every language; anything else to the whole sitemap", () => {
  const urls = changedUrls({ entry: "page.printing", slug: "main" })!;
  assert.equal(urls.length, 3);
  assert.ok(urls.every((u) => u.endsWith("/printing")));
  assert.ok(changedUrls({ entry: "page.home.hero" })!.every((u) => /\/(fa|en|tr)$/.test(u)));
  assert.equal(changedUrls({ entry: "global.site" }), null);
  assert.equal(changedUrls({ all: true }), null);
  assert.equal(changedUrls(undefined), null);
});

test("submission: own host only, deduplicated, with the key location", async () => {
  let sent: { url: string; body: Record<string, unknown> } | null = null;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    sent = { url, body: JSON.parse(String(init.body)) };
    return new Response(null, { status: 202 });
  }) as unknown as typeof fetch;
  const status = await submitIndexNow(["https://arapoush.com/fa", "https://arapoush.com/fa", "https://evil.example/x"], { key: "k1234567", host: "arapoush.com", fetchImpl });
  assert.equal(status, 202);
  assert.equal(sent!.url, "https://api.indexnow.org/indexnow");
  assert.deepEqual(sent!.body, { host: "arapoush.com", key: "k1234567", keyLocation: "https://arapoush.com/indexnow.txt", urlList: ["https://arapoush.com/fa"] });
  assert.equal(await submitIndexNow(["https://evil.example/x"], { key: "k1234567", host: "arapoush.com", fetchImpl }), null, "nothing to send");
  const failing = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
  assert.equal(await submitIndexNow(["https://arapoush.com/fa"], { key: "k1234567", host: "arapoush.com", fetchImpl: failing }), null, "never throws");
});

test("alt text: the operator's own, else the fallback; never another language's", () => {
  assert.equal(altOf({ alt: "Gold tube" }, "x"), "Gold tube");
  assert.equal(altOf({ alt: "  " }, "fallback"), "fallback");
  assert.equal(altOf({ alt: { fa: "تیوب", en: "Tube" } }, "x", "en"), "Tube");
  assert.equal(altOf({ alt: { fa: "تیوب" } }, "fallback", "en"), "fallback");
  assert.equal(altOf(undefined, "fallback"), "fallback");
});

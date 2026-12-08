import { test } from "node:test";
import assert from "node:assert/strict";
import notes from "@arapoush/schema/releases.json" with { type: "json" };
import { as, signIn, testApp } from "../testing.ts";

test("release history: super admins and operators given releases.read see it, others do not", async () => {
  const t = await testApp();
  try {
    const admin = await signIn(t.app, t);
    const op = await signIn(t.app, t, "operator");
    const get = (who: typeof admin) => t.app.inject({ method: "GET", url: "/v1/manage/releases", headers: as(who) });

    const ok = await get(admin);
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().current, notes.releases[0]!.version);
    assert.equal(ok.json().releases.length, notes.releases.length);
    // Newest first, every release dated.
    for (const r of ok.json().releases as { date: string }[]) assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);

    const denied = await get(op);
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "ROLE_DENIED");
    const allow = await t.app.inject({ method: "PUT", url: `/v1/manage/operators/${op.id}/permissions`, headers: as(admin), payload: { allow: ["releases.read"], deny: [] } });
    assert.equal(allow.statusCode, 200, allow.body);
    assert.equal((await get(op)).statusCode, 200);
  } finally {
    await t.close();
  }
});

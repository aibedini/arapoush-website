import { test } from "node:test";
import assert from "node:assert/strict";
import { testApp, signIn, stepUp, as } from "../testing.ts";
import { deliverChats } from "./chat.ts";

const TOKEN = "test-delivery-token-0123456789abcdef";
const BOT = "123456:AAbbCCddEEffGGhhIIjjKKllMMnnOOpp";
const site = { authorization: `Bearer ${TOKEN}`, "x-end-user-ip": "198.51.100.77" };

/** Stands in for the Telegram and Bale Bot APIs; records every call. */
function fakeBots() {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (!/api\.telegram\.org|tapi\.bale\.ai/.test(url)) return real(input, init);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ url, body });
    const method = url.split("/").pop();
    if (!url.includes(`/bot${BOT}/`)) return Response.json({ ok: false, description: "Unauthorized" }, { status: 401 });
    if (method === "getMe") return Response.json({ ok: true, result: { username: url.includes("bale") ? "arapoush_bale_bot" : "arapoush_bot" } });
    if (method === "getUpdates") return Response.json({ ok: true, result: [{ message: { chat: { id: 555, type: "private", first_name: "Ali" } } }] });
    if (body.chat_id === "999") return Response.json({ ok: false, description: "Bad Request: chat not found" }, { status: 400 });
    return Response.json({ ok: true, result: {} });
  }) as typeof fetch;
  return { calls, restore: () => void (globalThis.fetch = real) };
}

test("inquiry modal form: the department routes the ticket, every member is told by email, Telegram and Bale", async () => {
  const t = await testApp({ DELIVERY_TOKEN: TOKEN });
  const bots = fakeBots();
  try {
    const admin = await signIn(t.app, t, "super_admin");
    const ali = await signIn(t.app, t, "operator");
    const sara = await signIn(t.app, t, "operator");
    const other = await signIn(t.app, t, "operator");
    await t.app.inject({ method: "POST", url: "/v1/manage/teams", headers: as(admin), payload: { key: "design", name: "طراحی" } });
    const teams = (await t.app.inject({ method: "GET", url: "/v1/manage/teams", headers: { cookie: admin.cookie } })).json();
    const design = teams.find((x: { key: string }) => x.key === "design");
    const sales = teams.find((x: { key: string }) => x.key === "sales");
    await t.app.inject({ method: "PUT", url: `/v1/manage/teams/${design.id}/members`, headers: as(admin), payload: [{ id: ali.id, role: "agent" }, { id: sara.id, role: "lead" }] });
    await t.app.inject({ method: "PUT", url: `/v1/manage/teams/${sales.id}/members`, headers: as(admin), payload: [{ id: other.id, role: "agent" }] });

    // Bots: a wrong token is refused; the right one is saved (step-up required), tokens never come back.
    await stepUp(t.app, admin);
    const bad = await t.app.inject({ method: "PUT", url: "/v1/manage/helpdesk/bots/telegram", headers: as(admin), payload: { token: "123456:wrongwrongwrongwrongwrongwrong" } });
    assert.equal(bad.statusCode, 400);
    assert.equal(bad.json().code, "BAD_TOKEN");
    assert.ok(!bad.body.includes("wrongwrong"), "the token is not echoed");
    for (const ch of ["telegram", "bale"]) assert.equal((await t.app.inject({ method: "PUT", url: `/v1/manage/helpdesk/bots/${ch}`, headers: as(admin), payload: { token: BOT } })).statusCode, 200);
    const status = (await t.app.inject({ method: "GET", url: "/v1/manage/helpdesk/bots", headers: { cookie: ali.cookie } })).json();
    assert.deepEqual(status.bots.map((b: { botName: string }) => b.botName), ["@arapoush_bot", "@arapoush_bale_bot"]);
    assert.ok(!JSON.stringify(status).includes(BOT));
    const [row] = await t.db.q<{ token_enc: string }>(`SELECT token_enc FROM notify_bots WHERE channel = 'telegram'`);
    assert.ok(!row!.token_enc.includes("AAbb"), "token encrypted at rest");
    const chats = (await t.app.inject({ method: "GET", url: "/v1/manage/helpdesk/bots/telegram/chats", headers: { cookie: admin.cookie } })).json();
    assert.deepEqual(chats, [{ id: "555", name: "Ali", username: null, type: "private" }]);
    assert.equal((await t.app.inject({ method: "GET", url: "/v1/manage/helpdesk/bots/telegram/chats", headers: { cookie: ali.cookie } })).statusCode, 403, "only super admins list chats");

    // The super admin defines Ali's channels; Sara sets her own Bale chat and tests it.
    assert.equal((await t.app.inject({ method: "PUT", url: `/v1/manage/helpdesk/people/${ali.id}/prefs`, headers: as(admin), payload: { telegramChatId: "555", baleChatId: "777" } })).statusCode, 200);
    assert.equal((await t.app.inject({ method: "PUT", url: `/v1/manage/helpdesk/people/${ali.id}/prefs`, headers: as(sara), payload: { telegramChatId: "1" } })).statusCode, 403);
    assert.equal((await t.app.inject({ method: "PUT", url: "/v1/manage/me/prefs", headers: as(sara), payload: { baleChatId: "not an id" } })).statusCode, 400);
    assert.equal((await t.app.inject({ method: "PUT", url: "/v1/manage/me/prefs", headers: as(sara), payload: { baleChatId: "888", emailNotifications: false } })).statusCode, 200);
    assert.equal((await t.app.inject({ method: "POST", url: "/v1/manage/me/prefs/test", headers: as(sara), payload: { channel: "bale" } })).statusCode, 200);
    assert.equal((await t.app.inject({ method: "POST", url: "/v1/manage/me/prefs/test", headers: as(sara), payload: { channel: "telegram" } })).json().code, "NO_CHAT_ID");
    const people = (await t.app.inject({ method: "GET", url: "/v1/manage/helpdesk/people", headers: { cookie: other.cookie } })).json();
    const aliRow = people.find((p: { id: string }) => p.id === ali.id);
    assert.equal(aliRow.notify.telegramChatId, "•", "colleagues see that a channel is on, not the id");

    // The modal's form: department "design" → the design team; both members hear about it.
    const r = await t.app.inject({
      method: "POST",
      url: "/v1/delivery/forms/request",
      headers: site,
      payload: { locale: "fa", page: "/fa", values: { department: "design", name: "مینا", phone: "09120000000", reply: "phone", message: "طرح تیوب" } },
    });
    assert.equal(r.statusCode, 201, r.body);
    const { number } = r.json();
    const [tk] = await t.db.q<{ key: string }>(`SELECT tm.key FROM tickets t JOIN teams tm ON tm.id = t.team_id WHERE t.number = $1`, [number]);
    assert.equal(tk!.key, "design");
    const told = await t.db.q<{ principal_id: string }>(`SELECT principal_id FROM notifications WHERE kind = 'ticket.new'`);
    assert.deepEqual(new Set(told.map((x) => x.principal_id)), new Set([ali.id, sara.id]), "every member of the department, nobody else");
    const emails = await t.db.q<{ n: number }>(`SELECT count(*)::int AS n FROM email_outbox WHERE kind = 'notification'`);
    assert.equal(emails[0]!.n, 1, "Ali by email; Sara turned email off");

    bots.calls.length = 0;
    await deliverChats({ config: t.config, db: t.db }, t.app.log);
    const sent = bots.calls.filter((c) => c.url.endsWith("/sendMessage"));
    assert.deepEqual(sent.map((c) => `${c.url.includes("bale") ? "bale" : "telegram"}:${c.body.chat_id}`).sort(), ["bale:777", "bale:888", "telegram:555"]);
    assert.ok(sent.every((c) => String(c.body.text).includes(`#${number}`) && String(c.body.text).includes("/tickets/") && !String(c.body.text).includes("مینا")), "number and link, no customer data");

    // A department without members falls back to the form's default team (sales).
    const r2 = await t.app.inject({ method: "POST", url: "/v1/delivery/forms/request", headers: { ...site, "x-end-user-ip": "198.51.100.78" }, payload: { locale: "fa", page: "/fa", values: { department: "lab", name: "رضا", phone: "09120000001", reply: "phone", message: "آزمون" } } });
    const [tk2] = await t.db.q<{ key: string }>(`SELECT tm.key FROM tickets t JOIN teams tm ON tm.id = t.team_id WHERE t.number = $1`, [r2.json().number]);
    assert.equal(tk2!.key, "sales");

    // A chat that does not exist is given up at once, not retried for days.
    await t.app.inject({ method: "PUT", url: `/v1/manage/helpdesk/people/${other.id}/prefs`, headers: as(admin), payload: { telegramChatId: "999" } });
    const r3 = await t.app.inject({ method: "POST", url: "/v1/delivery/forms/request", headers: { ...site, "x-end-user-ip": "198.51.100.79" }, payload: { locale: "fa", page: "/fa", values: { department: "other", name: "سمیرا", phone: "09120000002", reply: "phone", message: "سلام" } } });
    assert.equal(r3.statusCode, 201, r3.body);
    await deliverChats({ config: t.config, db: t.db }, t.app.log);
    const dead = await t.db.q<{ status: string }>(`SELECT status FROM chat_outbox WHERE status = 'dead'`);
    assert.equal(dead.length, 1);
  } finally {
    bots.restore();
    await t.close();
  }
});

import type { FastifyBaseLogger } from "fastify";
import type { Deps } from "../app.ts";
import type { Config } from "../config.ts";
import type { Q } from "../db/index.ts";
import { ulid } from "../ids.ts";
import { pii, type Pii } from "./service.ts";

/**
 * Helpdesk notifications to Telegram and Bale. Both speak the same Bot API (sendMessage, getMe,
 * getUpdates), so one client serves both. A super admin stores one bot token per messenger
 * (encrypted); each operator's chat ids live in their prefs. Messages hold no customer data: the
 * ticket number, the team and a console link.
 */
export const CHAT_CHANNELS = ["telegram", "bale"] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];
export const CHAT_PREF: Record<ChatChannel, "telegramChatId" | "baleChatId"> = { telegram: "telegramChatId", bale: "baleChatId" };
/** A numeric chat id (users are positive, groups negative) or a public channel's @username. */
export const CHAT_ID = /^(-?\d{1,20}|@[A-Za-z0-9_]{5,32})$/;

const MAX_ATTEMPTS = 10;
const aad = (tenant: string, channel: ChatChannel) => `notify-bot:${tenant}:${channel}`;

export const apiBase = (config: Config, channel: ChatChannel) => (channel === "telegram" ? config.TELEGRAM_API_URL : config.BALE_API_URL).replace(/\/$/, "");

type BotReply<T> = { ok: boolean; result?: T; description?: string };
/** One Bot API call. Errors never echo the token (it is part of the URL). */
export async function botCall<T>(config: Config, channel: ChatChannel, token: string, method: string, body?: Record<string, unknown>): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`${apiBase(config, channel)}/bot${token}/${method}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    throw new Error(`${channel} unreachable: ${(e as Error).name === "TimeoutError" ? "timeout" : ((e as Error).cause as Error | undefined)?.message ?? (e as Error).message}`.replaceAll(token, "***").slice(0, 300));
  }
  const j = (await r.json().catch(() => ({}))) as BotReply<T>;
  if (!r.ok || !j.ok) throw new Error(`${channel} ${r.status}: ${j.description ?? r.statusText}`.replaceAll(token, "***").slice(0, 300));
  return j.result as T;
}

export async function botToken(q: Q, keys: Pii, tenant: string, channel: ChatChannel): Promise<string | null> {
  const [b] = await q<{ token_enc: string; key_id: string }>(`SELECT token_enc, key_id FROM notify_bots WHERE tenant_id = $1 AND channel = $2`, [tenant, channel]);
  return b ? keys.decrypt<string>(aad(tenant, channel), b.key_id, b.token_enc) : null;
}

export async function saveBot(q: Q, keys: Pii, tenant: string, channel: ChatChannel, token: string, botName: string | null, by: string) {
  const enc = keys.encrypt(aad(tenant, channel), token);
  await q(
    `INSERT INTO notify_bots (tenant_id, channel, token_enc, key_id, bot_name, updated_by) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (tenant_id, channel) DO UPDATE SET token_enc = EXCLUDED.token_enc, key_id = EXCLUDED.key_id, bot_name = EXCLUDED.bot_name, updated_by = EXCLUDED.updated_by, updated_at = clock_timestamp()`,
    [tenant, channel, enc.payload, enc.keyId, botName, by],
  );
}

export async function configuredChannels(q: Q, tenant: string): Promise<Set<ChatChannel>> {
  return new Set((await q<{ channel: ChatChannel }>(`SELECT channel FROM notify_bots WHERE tenant_id = $1`, [tenant])).map((r) => r.channel));
}

export async function enqueueChat(q: Q, keys: Pii, tenant: string, m: { channel: ChatChannel; chatId: string; text: string; ticketId?: string | null }) {
  const id = ulid("cht_");
  const enc = keys.encrypt(id, { chatId: m.chatId, text: m.text });
  await q(`INSERT INTO chat_outbox (id, tenant_id, channel, ticket_id, message_enc, key_id) VALUES ($1,$2,$3,$4,$5,$6)`, [id, tenant, m.channel, m.ticketId ?? null, enc.payload, enc.keyId]);
  return id;
}

/** Sends queued chat messages (at least once, backoff 1 min … 6 h). */
export async function deliverChats(deps: Deps, log: FastifyBaseLogger) {
  const { db, config } = deps;
  const keys = pii(config);
  const due = await db.q<{ id: string; channel: ChatChannel; attempt: number; message_enc: string; key_id: string }>(
    `SELECT id, channel, attempt, message_enc, key_id FROM chat_outbox WHERE tenant_id = $1 AND status = 'pending' AND next_attempt_at <= clock_timestamp() ORDER BY created_at LIMIT 30`,
    [config.TENANT],
  );
  const tokens = new Map<ChatChannel, string | null>();
  for (const m of due) {
    let error: string | null = null;
    let dead = false;
    try {
      if (!tokens.has(m.channel)) tokens.set(m.channel, await botToken(db.q, keys, config.TENANT, m.channel));
      const token = tokens.get(m.channel);
      if (!token) {
        dead = true;
        throw new Error(`${m.channel} bot is not set up`);
      }
      const msg = keys.decrypt<{ chatId: string; text: string }>(m.id, m.key_id, m.message_enc);
      await botCall(config, m.channel, token, "sendMessage", { chat_id: msg.chatId, text: msg.text, disable_web_page_preview: true });
    } catch (e) {
      error = (e as Error).message.slice(0, 300);
      // A chat that does not exist or blocked the bot will not start working on its own.
      if (/ 40[03]: /.test(error)) dead = true;
    }
    const attempt = m.attempt + 1;
    await db.q(`UPDATE chat_outbox SET attempt = $2, last_error = $3, status = $4, next_attempt_at = clock_timestamp() + make_interval(mins => $5::int) WHERE id = $1`, [
      m.id,
      attempt,
      error,
      error ? (dead || attempt >= MAX_ATTEMPTS ? "dead" : "pending") : "sent",
      Math.min(360, 2 ** Math.min(attempt, 9)),
    ]);
    if (error) log.warn({ id: m.id, channel: m.channel, attempt, error }, "chat notification not sent");
  }
  await db.q(`DELETE FROM chat_outbox WHERE tenant_id = $1 AND status IN ('sent','dead') AND created_at < clock_timestamp() - interval '30 days'`, [config.TENANT]);
}

/** Chats that wrote to the bot lately (to find an operator's chat id). Names only, no messages. */
export async function recentChats(config: Config, channel: ChatChannel, token: string) {
  type Upd = { message?: { chat: Chat }; my_chat_member?: { chat: Chat }; channel_post?: { chat: Chat } };
  type Chat = { id: number; type: string; title?: string; username?: string; first_name?: string; last_name?: string };
  const updates = await botCall<Upd[]>(config, channel, token, "getUpdates", { limit: 100, allowed_updates: ["message", "my_chat_member", "channel_post"] });
  const seen = new Map<string, { id: string; name: string; username: string | null; type: string }>();
  for (const u of updates.reverse()) {
    const c = u.message?.chat ?? u.my_chat_member?.chat ?? u.channel_post?.chat;
    if (!c || seen.has(String(c.id))) continue;
    seen.set(String(c.id), { id: String(c.id), name: (c.title ?? [c.first_name, c.last_name].filter(Boolean).join(" ")).slice(0, 120) || String(c.id), username: c.username ?? null, type: c.type });
  }
  return [...seen.values()].slice(0, 30);
}

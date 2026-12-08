import { AsyncLocalStorage } from "node:async_hooks";
import type { Deps } from "../app.ts";
import type { Q } from "../db/index.ts";
import { Problem } from "../http/problem.ts";
import { ulid } from "../ids.ts";

/**
 * Prepaid AI credit (dollars). The vendor tops it up from the server's CLI (`ai-credit:topup`); every
 * AI call records what it cost at the provider's list price, and the console shows what is left.
 * Once a top-up exists, an AI job that starts at a zero or negative balance answers
 * 402 AI_CREDIT_EXHAUSTED. A job already running finishes, so the last one can take the balance a few
 * cents below zero.
 *
 * The engine reports usage with `recordUsage` from wherever it calls a provider; `metered` collects it
 * for one job (AsyncLocalStorage follows the job through Promise.all and retries) and writes one
 * ledger row.
 */

/** USD per million tokens (input, cache read, output). Conservative: DeepSeek at its peak rate. */
type Price = { in: number; cacheRead?: number; out: number };
const TEXT_PRICES: [RegExp, Price][] = [
  [/^claude-(fable|mythos)-5-2/, { in: 8, cacheRead: 0.2, out: 40 }],
  [/^claude-(fable|mythos)-5/, { in: 10, cacheRead: 1, out: 50 }],
  [/^claude-opus-5-5/, { in: 4, cacheRead: 0.2, out: 20 }],
  [/^claude-opus-/, { in: 5, cacheRead: 0.5, out: 25 }],
  [/^claude-sonnet-5/, { in: 2, cacheRead: 0.1, out: 10 }],
  [/^claude-sonnet-/, { in: 3, cacheRead: 0.3, out: 15 }],
  [/^claude-haiku-5/, { in: 0.1, cacheRead: 0.01, out: 0.5 }],
  [/^claude-haiku-/, { in: 1, cacheRead: 0.1, out: 5 }],
  [/^deepseek-v4-pro|^deepseek-pro/, { in: 1.32, cacheRead: 0.044, out: 3.96 }],
  [/^deepseek-/, { in: 0.3, cacheRead: 0.006, out: 1.2 }],
  [/^gpt-.*(nano)/, { in: 0.1, out: 0.4 }],
  [/^gpt-.*(mini)/, { in: 0.5, out: 2 }],
];
/** A model not in the table is charged like a large one, so credit is never undercounted. */
const UNKNOWN_TEXT: Price = { in: 5, out: 25 };
/** Per generated image (1536×1024); per 1,000 web searches. */
export const IMAGE_USD = 0.25;
export const SEARCH_USD = 10 / 1000;

export const priceOf = (model: string): Price => TEXT_PRICES.find(([re]) => re.test(model))?.[1] ?? UNKNOWN_TEXT;

export type Usage = { provider: string; model: string; input?: number; cacheRead?: number; output?: number; images?: number; searches?: number };

export function costOf(u: Usage): number {
  const p = priceOf(u.model);
  return ((u.input ?? 0) * p.in + (u.cacheRead ?? 0) * (p.cacheRead ?? p.in) + (u.output ?? 0) * p.out) / 1e6 + (u.images ?? 0) * IMAGE_USD + (u.searches ?? 0) * SEARCH_USD;
}

type Meter = { usd: number; input: number; output: number; images: number; searches: number; provider: string | null; model: string | null };
const current = new AsyncLocalStorage<Meter>();

/** Called by the engine after every provider answer (also for retries and failed parses: they cost too). */
export function recordUsage(u: Usage) {
  const m = current.getStore();
  if (!m) return;
  m.usd += costOf(u);
  m.input += (u.input ?? 0) + (u.cacheRead ?? 0);
  m.output += u.output ?? 0;
  m.images += u.images ?? 0;
  m.searches += u.searches ?? 0;
  m.provider ??= u.provider;
  m.model ??= u.model;
}

type Settings = { enforced: boolean; warn_below_usd: string | number };
async function settings(q: Q, tenant: string): Promise<{ enforced: boolean; warnBelow: number }> {
  const [s] = await q<Settings>(`SELECT enforced, warn_below_usd FROM ai_credit_settings WHERE tenant_id = $1`, [tenant]);
  return { enforced: !!s?.enforced, warnBelow: Number(s?.warn_below_usd ?? 5) };
}

export async function balance(q: Q, tenant: string): Promise<number> {
  const [r] = await q<{ sum: string | null }>(`SELECT SUM(amount_usd) AS sum FROM ai_credit_ledger WHERE tenant_id = $1`, [tenant]);
  return Number(r?.sum ?? 0);
}

export const creditExhausted = (left: number) =>
  new Problem(402, "AI_CREDIT_EXHAUSTED", `Insufficient API credit: $${left.toFixed(2)} left. Ask your provider to top up the AI credit.`, { balanceUsd: Number(left.toFixed(4)) });

/** Refuses to start when the credit is spent (enforced installs only). */
export async function assertCredit(deps: Deps) {
  const t = deps.config.TENANT;
  const s = await settings(deps.db.q, t);
  if (!s.enforced) return;
  const left = await balance(deps.db.q, t);
  if (left <= 0) throw creditExhausted(left);
}

/**
 * Runs one AI job: checks the credit, collects the job's usage and books it (also when the job fails
 * part-way: what the provider billed is spent). `check: false` books without refusing (the key test).
 */
export async function metered<T>(deps: Deps, feature: string, actor: string | null, fn: () => Promise<T>, o: { check?: boolean } = {}): Promise<T> {
  if (o.check !== false) await assertCredit(deps);
  const m: Meter = { usd: 0, input: 0, output: 0, images: 0, searches: 0, provider: null, model: null };
  try {
    return await current.run(m, fn);
  } finally {
    if (m.usd > 0 || m.input || m.output || m.images) {
      await deps.db.q(
        `INSERT INTO ai_credit_ledger (id, tenant_id, kind, amount_usd, feature, provider, model, input_tokens, output_tokens, images, searches, actor)
         VALUES ($1,$2,'usage',$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [ulid("aic_"), deps.config.TENANT, -Number(m.usd.toFixed(6)), feature, m.provider, m.model, m.input, m.output, m.images, m.searches, actor],
      );
    }
  }
}

/** CLI: adds dollars (or takes them away with a negative adjustment). A top-up turns the limit on. */
export async function addCredit(deps: Deps, kind: "topup" | "adjust", usd: number, note: string | null, actor: string) {
  if (!Number.isFinite(usd) || usd === 0 || Math.abs(usd) > 1_000_000) throw new Error("Give an amount in dollars, e.g. 50");
  if (kind === "topup" && usd < 0) throw new Error("A top-up is positive; use ai-credit:adjust to take credit away");
  const t = deps.config.TENANT;
  await deps.db.tx(async (q) => {
    await q(`INSERT INTO ai_credit_ledger (id, tenant_id, kind, amount_usd, note, actor) VALUES ($1,$2,$3,$4,$5,$6)`, [ulid("aic_"), t, kind, usd, note, actor]);
    if (kind === "topup") await setEnforced(q, t, true);
  });
}

export async function setEnforced(q: Q, tenant: string, on: boolean) {
  await q(
    `INSERT INTO ai_credit_settings (tenant_id, enforced) VALUES ($1,$2)
     ON CONFLICT (tenant_id) DO UPDATE SET enforced = EXCLUDED.enforced, updated_at = clock_timestamp()`,
    [tenant, on],
  );
}

const FEATURE_LABEL: Record<string, string> = {
  translate: "ترجمه",
  "blog.suggest": "پیشنهاد سئوی مقاله",
  "blog.draft": "پیش‌نویس مقاله",
  "blog.cover": "تصویر شاخص",
  "ai.test": "آزمایش اتصال",
};

/** The dashboard's view: balance, this month, by feature, the latest entries. */
export async function creditView(q: Q, tenant: string) {
  const s = await settings(q, tenant);
  type Sum = { kind: string; sum: string | null };
  const sums = await q<Sum>(`SELECT kind, SUM(amount_usd) AS sum FROM ai_credit_ledger WHERE tenant_id = $1 GROUP BY kind`, [tenant]);
  const total = (k: string) => Number(sums.find((r) => r.kind === k)?.sum ?? 0);
  const [month] = await q<{ sum: string | null }>(
    `SELECT SUM(amount_usd) AS sum FROM ai_credit_ledger WHERE tenant_id = $1 AND kind = 'usage' AND created_at >= date_trunc('month', clock_timestamp())`,
    [tenant],
  );
  const byFeature = await q<{ feature: string | null; usd: string; calls: string }>(
    `SELECT feature, -SUM(amount_usd) AS usd, COUNT(*) AS calls FROM ai_credit_ledger
      WHERE tenant_id = $1 AND kind = 'usage' AND created_at >= date_trunc('month', clock_timestamp()) GROUP BY feature ORDER BY 2 DESC`,
    [tenant],
  );
  const recent = await q<{ id: string; kind: string; amount_usd: string; feature: string | null; model: string | null; input_tokens: string; output_tokens: string; images: number; note: string | null; created_at: Date }>(
    `SELECT id, kind, amount_usd, feature, model, input_tokens, output_tokens, images, note, created_at FROM ai_credit_ledger WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 20`,
    [tenant],
  );
  const toppedUp = total("topup") + total("adjust");
  const left = toppedUp + total("usage");
  const r4 = (n: number) => Number(n.toFixed(4));
  return {
    enforced: s.enforced,
    balanceUsd: r4(left),
    toppedUpUsd: r4(toppedUp),
    spentUsd: r4(-total("usage")),
    monthSpentUsd: r4(-Number(month?.sum ?? 0)),
    warnBelowUsd: s.warnBelow,
    state: !s.enforced ? ("unlimited" as const) : left <= 0 ? ("exhausted" as const) : left < s.warnBelow ? ("low" as const) : ("ok" as const),
    byFeature: byFeature.map((f) => ({ feature: f.feature ?? "other", label: FEATURE_LABEL[f.feature ?? ""] ?? f.feature ?? "other", usd: r4(Number(f.usd)), calls: Number(f.calls) })),
    recent: recent.map((r) => ({
      id: r.id,
      kind: r.kind as "topup" | "usage" | "adjust",
      usd: r4(Number(r.amount_usd)),
      feature: r.feature,
      model: r.model,
      inputTokens: Number(r.input_tokens),
      outputTokens: Number(r.output_tokens),
      images: r.images,
      note: r.note,
      at: new Date(r.created_at).toISOString(),
    })),
  };
}

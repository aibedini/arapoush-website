import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { LOCALE_INFO, type Locale } from "@arapoush/schema";
import type { Deps } from "../app.ts";
import { Problem } from "../http/problem.ts";
import { ai as engines, recordAnthropic } from "../ai/engine.ts";
import { metered } from "../ai/credit.ts";
import { resolveAi, type TextAi } from "../ai/settings.ts";

/** One string to translate. `max` is the field's length limit, passed to the model as a hint. */
export type Seg = { key: string; text: string; max?: number };
type Log = { warn: (o: object, msg: string) => void };

const Out = z.object({ segments: z.array(z.object({ key: z.string(), text: z.string() })) });

/** Segments per request stay small enough for a complete answer (Persian text costs more tokens). */
const CHUNK_CHARS = 6000;
const CHUNK_SEGMENTS = 120;
/** Requests to the model at once, across targets and chunks. */
const PARALLEL = 3;

/** A text longer than this is sent in parts (whole sentences), so each answer stays complete and in step. */
export const PART_CHARS = 1500;
const PART_SEP = "~part";

/** Sentences with the whitespace that follows each (Latin, Persian and Turkish end marks; line breaks). */
function sentences(text: string): { s: string; gap: string }[] {
  const out: { s: string; gap: string }[] = [];
  const re = /([.!?؟…。]+["'»”)\]]*|\n)(\s+)/g;
  let from = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const end = m.index + m[1]!.length;
    out.push({ s: text.slice(from, end), gap: m[2]! });
    from = end + m[2]!.length;
  }
  if (from < text.length) out.push({ s: text.slice(from), gap: "" });
  return out;
}

/** Splits a long text into parts of whole sentences, each at most `size` characters (a longer sentence stays whole). */
export function splitText(text: string, size = PART_CHARS): { text: string; gap: string }[] {
  if (text.length <= size) return [{ text, gap: "" }];
  const parts: { text: string; gap: string }[] = [];
  let cur = "";
  let gap = "";
  for (const x of sentences(text)) {
    if (cur && cur.length + gap.length + x.s.length > size) {
      parts.push({ text: cur, gap });
      cur = x.s;
    } else cur = cur ? cur + gap + x.s : x.s;
    gap = x.gap;
  }
  if (cur) parts.push({ text: cur, gap: "" });
  return parts;
}

/** Long segments become parts `key~part0`, `key~part1`, …; `join` puts the translations back together. */
export function splitSegments(segs: Seg[], size = PART_CHARS) {
  const gaps = new Map<string, string[]>();
  const out: Seg[] = [];
  for (const s of segs) {
    const parts = splitText(s.text, size);
    if (parts.length === 1) {
      out.push(s);
      continue;
    }
    gaps.set(s.key, parts.map((p) => p.gap));
    parts.forEach((p, i) => out.push({ key: `${s.key}${PART_SEP}${i}`, text: p.text, ...(s.max ? { max: Math.max(20, Math.floor((s.max * p.text.length) / s.text.length)) } : {}) }));
  }
  const join = (m: Map<string, string>) => {
    for (const [key, g] of gaps) {
      const parts = g.map((_, i) => m.get(`${key}${PART_SEP}${i}`));
      g.forEach((_, i) => m.delete(`${key}${PART_SEP}${i}`));
      // A text is only written back when every part came back.
      if (parts.every((p): p is string => !!p?.trim())) m.set(key, parts.map((p, i) => p.trim() + (g[i] || (i < g.length - 1 ? " " : ""))).join(""));
    }
    return m;
  };
  return { segments: out, join };
}

/** Cuts a text to `max` characters at the last sentence end (else the last word) that fits. */
export function clampText(text: string, max: number): string {
  const chars = [...text];
  if (chars.length <= max) return text;
  const head = chars.slice(0, max).join("");
  const ends = [...head.matchAll(/[.!?؟…。]["'»”)\]]*(?=\s|$)/g)];
  const last = ends.at(-1);
  if (last && last.index! + last[0].length >= max * 0.5) return head.slice(0, last.index! + last[0].length).trim();
  const space = head.search(/\s\S*$/);
  return (space > max * 0.5 ? head.slice(0, space) : head).trim();
}

export function chunks(segs: Seg[]): Seg[][] {
  const out: Seg[][] = [];
  let cur: Seg[] = [];
  let size = 0;
  for (const s of segs) {
    if (cur.length && (size + s.text.length > CHUNK_CHARS || cur.length >= CHUNK_SEGMENTS)) (out.push(cur), (cur = []), (size = 0));
    cur.push(s);
    size += s.text.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

const SYSTEM =
  "You translate the website and articles of Arapoush, a manufacturer of multi-layer plastic tubes and effervescent tablet tubes (packaging for cosmetics, pharma, hygiene and food). " +
  "Translate each segment faithfully and naturally for customers and search readers in the target language, using the industry's usual terms. Website copy (headings, buttons, labels) stays short and idiomatic, like a native copywriter would write it. " +
  "Keep the inline markup exactly: **bold**, *italic*, [link text](url) - translate the link text, never the url. Keep line breaks, placeholders like {name} or {{count}}, numbers, units, codes and brand names (Arapoush, OPEX). " +
  "When a segment has a `max`, the translation must not be longer than that many characters. " +
  "Return every segment with its key unchanged.";

/** One model call: one chunk into one language. */
function callModel(ai: TextAi, client: Anthropic | null, log: Log, from: Locale, to: Locale, segs: Seg[], note?: string) {
  const system = SYSTEM + (note ? `\n\nEditor's instructions for this job: ${note}` : "");
  const user = `Translate from ${LOCALE_INFO[from].name} to ${LOCALE_INFO[to].name}.\n\n${JSON.stringify({ segments: segs })}`;
  return ask(ai, client, log, system, user);
}

const SHORTEN =
  "You shorten translations of the Arapoush website and articles. Each segment has a `max` (characters). Rewrite it in the same language so it is at most `max` characters, " +
  "keeping the meaning, the key facts and the inline markup (**bold**, *italic*, [text](url)). Drop the least important details first; end on a complete sentence. Return every segment with its key unchanged.";

/** Asks the model to rewrite over-long translations within their limit. */
function shorten(ai: TextAi, client: Anthropic | null, log: Log, to: Locale, segs: Seg[]) {
  return ask(ai, client, log, SHORTEN, `Language: ${LOCALE_INFO[to].name}.\n\n${JSON.stringify({ segments: segs })}`);
}

async function ask(ai: TextAi, client: Anthropic | null, log: Log, system: string, user: string) {
  // DeepSeek / OpenAI: the shared JSON call (same schema, same prompt); translation needs no thinking.
  if (!client) return (await engines.json(ai, log, { system, user, schema: Out, effort: "low" })).segments;
  const res = await client.beta.messages.parse({
    model: ai.model,
    max_tokens: 16000,
    // A refused request is retried on a fallback model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(Out) },
    system,
    messages: [{ role: "user", content: user }],
  });
  recordAnthropic(ai.model, res.usage);
  if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") throw new Error(res.stop_reason);
  if (!res.parsed_output) throw new Error("empty output");
  return res.parsed_output.segments;
}

/** Runs `jobs` with at most `n` at a time. */
async function pool<T>(jobs: (() => Promise<T>)[], n: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, jobs.length) }, async () => {
      while (next < jobs.length) {
        const i = next++;
        out[i] = await jobs[i]!();
      }
    }),
  );
  return out;
}

/** What each target language needs (in mode "missing" the lists differ per language). */
export type TranslateJob = { from: Locale; targets: { to: Locale; segments: Seg[] }[]; note?: string };
/** Per target: key → translated text (only keys that came back non-empty). */
export type TranslateResult = Map<Locale, Map<string, string>>;

async function run(ai: TextAi, log: Log, job: TranslateJob): Promise<TranslateResult> {
  const client = ai.provider === "anthropic" ? new Anthropic({ apiKey: ai.apiKey, timeout: 180_000, maxRetries: 2 }) : null;
  const split = job.targets.map(({ to, segments }) => ({ to, segments, parts: splitSegments(segments) }));
  const tasks = split.flatMap(({ to, parts }) => chunks(parts.segments).map((p) => ({ to, p })));
  try {
    const answers = await pool(
      tasks.map(({ to, p }) => () => callModel(ai, client, log, job.from, to, p, job.note)),
      PARALLEL,
    );
    const out: TranslateResult = new Map(job.targets.map((t) => [t.to, new Map()]));
    tasks.forEach(({ to, p }, i) => {
      const asked = new Set(p.map((s) => s.key));
      for (const s of answers[i]!) if (asked.has(s.key) && s.text.trim()) out.get(to)!.set(s.key, s.text);
    });
    for (const t of split) t.parts.join(out.get(t.to)!);
    await fitLimits(ai, client, log, split, out);
    return out;
  } catch (e) {
    if (e instanceof Problem) throw e;
    log.warn({ err: e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : (e as Error).message }, "AI translation failed");
    throw new Problem(502, "AI_FAILED", "The translation service did not answer; try again");
  }
}

/**
 * Keeps every translation within its field's limit (an English excerpt runs longer than the Persian one):
 * over-long texts are rewritten shorter by the model once, and anything still too long is cut at a sentence end.
 */
async function fitLimits(ai: TextAi, client: Anthropic | null, log: Log, targets: { to: Locale; segments: Seg[] }[], out: TranslateResult) {
  const over = targets
    .map(({ to, segments }) => ({ to, segs: segments.filter((s) => s.max && [...(out.get(to)!.get(s.key) ?? "")].length > s.max).map((s) => ({ key: s.key, text: out.get(to)!.get(s.key)!, max: s.max })) }))
    .filter((x) => x.segs.length);
  await pool(
    over.flatMap(({ to, segs }) =>
      chunks(segs).map((p) => async () => {
        try {
          const asked = new Set(p.map((s) => s.key));
          for (const s of await shorten(ai, client, log, to, p)) if (asked.has(s.key) && s.text.trim()) out.get(to)!.set(s.key, s.text);
        } catch (e) {
          // The translation stands; it is cut below.
          log.warn({ err: (e as Error).message }, "AI shortening failed");
        }
      }),
    ),
    PARALLEL,
  );
  for (const { to, segments } of targets) for (const s of segments) if (s.max && out.get(to)!.has(s.key)) out.get(to)!.set(s.key, clampText(out.get(to)!.get(s.key)!, s.max));
}

/** The engine: the configured AI service in production; tests swap `engine.translate` for a fake. */
export const engine = { translate: run };

/** The text AI service, or 503 AI_OFF when none is set up (OPEX settings, or ANTHROPIC_API_KEY). */
export async function assertAi(deps: Deps): Promise<TextAi> {
  const ai = (await resolveAi(deps)).text;
  if (!ai) throw new Problem(503, "AI_OFF", "No AI service is set up (Settings → AI, or ANTHROPIC_API_KEY on the server)");
  return ai;
}

export async function translate(deps: Deps, log: Log, job: TranslateJob, actor: string | null = null): Promise<TranslateResult> {
  const targets = job.targets.filter((t) => t.segments.length);
  if (!targets.length) return new Map(job.targets.map((t) => [t.to, new Map()]));
  const ai = await assertAi(deps);
  // Booked against the prepaid AI credit; refused when it is spent.
  const out = await metered(deps, "translate", actor, () => engine.translate(ai, log, { ...job, targets }));
  for (const t of job.targets) if (!out.has(t.to)) out.set(t.to, new Map());
  return out;
}

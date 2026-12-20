import { z } from "zod";
import type { Deps } from "../app.ts";
import { inquiryKeys } from "../inquiries/crypto.ts";
import type { WritingSettings } from "./persianWriting.ts";

/**
 * AI services the console uses (translation, article drafting, keyword suggestions, cover images).
 * Stored in site_settings as section "ai"; API keys are encrypted and never returned. The server's
 * ANTHROPIC_API_KEY, when set, is the text service while no other is chosen.
 */
export const TEXT_PROVIDERS = ["none", "anthropic", "deepseek", "openai"] as const;
export const IMAGE_PROVIDERS = ["none", "openai"] as const;
export type TextProvider = Exclude<(typeof TEXT_PROVIDERS)[number], "none">;

/** Default model per provider (the editor can name another). */
export const DEFAULT_MODEL: Record<TextProvider | "openai-image", string> = {
  anthropic: "claude-opus-5-5",
  deepseek: "deepseek-flash",
  openai: "gpt-4.1",
  "openai-image": "gpt-image-1",
};

/** DeepSeek retired these names (2026-07-24); they now mean its current flash model. */
const RETIRED: Record<string, string> = { "deepseek-chat": "deepseek-flash", "deepseek-reasoner": "deepseek-flash" };
export const currentModel = (provider: TextProvider, model: string) => {
  const m = model.trim() || DEFAULT_MODEL[provider];
  return provider === "deepseek" ? (RETIRED[m] ?? m) : m;
};

const Key = z.string().max(400).nullable().default(null).describe("Stored encrypted; answered as •••••• when set.");
export const AiConfig = z.strictObject({
  text: z.strictObject({ provider: z.enum(TEXT_PROVIDERS).default("none"), apiKey: Key, model: z.string().max(100).default("") }).default({ provider: "none", apiKey: null, model: "" }),
  image: z.strictObject({ provider: z.enum(IMAGE_PROVIDERS).default("none"), apiKey: Key, model: z.string().max(100).default("") }).default({ provider: "none", apiKey: null, model: "" }),
  writing: z
    .strictObject({
      persian: z.boolean().default(true).describe("Add the persian-writing guide's rules whenever the AI writes or translates into Persian."),
      notes: z.string().max(2000).default("").describe("Extra house rules for Persian text (they win over the guide)."),
    })
    .default({ persian: true, notes: "" })
    .describe("Writing rules for AI text (github.com/ali2000hos/persian-writing)."),
});
export type AiConfigT = z.infer<typeof AiConfig>;

export type TextAi = { provider: TextProvider; apiKey: string; model: string; source: "settings" | "env"; writing?: WritingSettings };
export type ImageAi = { provider: "openai"; apiKey: string; model: string };
export type Ai = { text: TextAi | null; image: ImageAi | null };

const MASK = "••••••";
const ROW = "settings:ai";

async function row(deps: Deps) {
  const [r] = await deps.db.q<{ data: unknown }>(`SELECT data FROM site_settings WHERE tenant_id = $1 AND section = 'ai'`, [deps.config.TENANT]);
  const parsed = AiConfig.safeParse(r?.data ?? {});
  return parsed.success ? parsed.data : AiConfig.parse({});
}

function open(deps: Deps, v: string | null): string | null {
  if (!v) return null;
  try {
    const [, keyId, payload] = v.split(":");
    return String(inquiryKeys(deps.config).decrypt(ROW, keyId!, payload!));
  } catch {
    return null;
  }
}

/** The settings for the console: keys masked. `envText` says the server key is in use. */
export async function loadAiConfig(deps: Deps) {
  const c = await row(deps);
  return {
    config: { text: { ...c.text, apiKey: c.text.apiKey ? MASK : null }, image: { ...c.image, apiKey: c.image.apiKey ? MASK : null }, writing: c.writing },
    env: { anthropicKey: !!deps.config.ANTHROPIC_API_KEY },
  };
}

/** Saves; a masked key keeps the stored one, an empty key removes it. */
export async function saveAiConfig(deps: Deps, next: AiConfigT, by: string) {
  const cur = await row(deps);
  const keys = inquiryKeys(deps.config);
  const seal = (v: string | null, old: string | null) => {
    if (v === MASK) return old;
    if (!v?.trim()) return null;
    const e = keys.encrypt(ROW, v.trim());
    return `enc:${e.keyId}:${e.payload}`;
  };
  const stored: AiConfigT = {
    text: { ...next.text, apiKey: seal(next.text.apiKey, cur.text.apiKey) },
    image: { ...next.image, apiKey: seal(next.image.apiKey, cur.image.apiKey) },
    writing: { persian: next.writing.persian, notes: next.writing.notes.trim() },
  };
  await deps.db.q(
    `INSERT INTO site_settings (tenant_id, section, data, updated_by) VALUES ($1,'ai',$2::jsonb,$3)
     ON CONFLICT (tenant_id, section) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = clock_timestamp()`,
    [deps.config.TENANT, JSON.stringify(stored), by],
  );
  return { text: { ...stored.text, apiKey: stored.text.apiKey ? MASK : null }, image: { ...stored.image, apiKey: stored.image.apiKey ? MASK : null }, writing: stored.writing };
}

/** The stored key of a part, when that part is set to `provider` (for listing models before a save). */
export async function storedKey(deps: Deps, part: "text" | "image", provider: string): Promise<string | null> {
  const c = await row(deps);
  if (c[part].provider !== provider) return null;
  return open(deps, c[part].apiKey);
}

export { MASK };

/** The services to call now (null = off). */
export async function resolveAi(deps: Deps): Promise<Ai> {
  const c = await row(deps);
  let text: TextAi | null = null;
  const key = open(deps, c.text.apiKey);
  if (c.text.provider !== "none" && key) text = { provider: c.text.provider, apiKey: key, model: currentModel(c.text.provider, c.text.model), source: "settings", writing: c.writing };
  else if (deps.config.ANTHROPIC_API_KEY) text = { provider: "anthropic", apiKey: deps.config.ANTHROPIC_API_KEY, model: DEFAULT_MODEL.anthropic, source: "env", writing: c.writing };
  const imageKey = open(deps, c.image.apiKey);
  const image: ImageAi | null = c.image.provider === "openai" && imageKey ? { provider: "openai", apiKey: imageKey, model: c.image.model || DEFAULT_MODEL["openai-image"] } : null;
  return { text, image };
}

/** What the editor may offer: text AI, web research (Claude's web search) and image generation. */
export async function aiStatus(deps: Deps) {
  const ai = await resolveAi(deps);
  return { text: !!ai.text, provider: ai.text?.provider ?? null, search: ai.text?.provider === "anthropic", image: !!ai.image };
}

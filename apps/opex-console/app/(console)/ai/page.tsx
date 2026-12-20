"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { can, useAction, useApi, useMe } from "@/lib/hooks";
import { ErrorNote, Loading, PageHead } from "@/components/ui";

type Part = { provider: string; apiKey: string | null; model: string };
type Writing = { persian: boolean; notes: string };
type Settings = { config: { text: Part; image: Part; writing: Writing }; env: { anthropicKey: boolean } };
type Model = { id: string; name: string; contextWindow: number | null; maxOutput: number | null; vision: boolean; thinking: boolean };
type Test = { ok: boolean; provider: string | null; model: string | null; error: string | null };

const TEXT: [string, string, string][] = [
  ["none", "خاموش", ""],
  ["anthropic", "Claude (Anthropic)", "claude-opus-5-5"],
  ["deepseek", "DeepSeek", "deepseek-flash"],
  ["openai", "OpenAI (ChatGPT)", "gpt-4.1"],
];
const KEY_HELP: Record<string, string> = {
  anthropic: "کلید از console.anthropic.com ← API Keys. تنها سرویسی که جست‌وجوی وب برای نوشتن مقاله از روی موضوع دارد.",
  deepseek: "کلید از platform.deepseek.com ← API keys. ارزان؛ ترجمه، پیشنهاد کلمات کلیدی و نوشتن مقاله از روی لینک‌ها. لیست مدل‌ها (از جمله مدل‌های تصویرخوان) مستقیم از خود دیپ‌سیک گرفته می‌شود.",
  openai: "کلید از platform.openai.com ← API keys.",
};

const tokens = (n: number | null) => (n == null ? null : n >= 1_000_000 ? `${Math.round(n / 100_000) / 10}M` : `${Math.round(n / 1000)}K`);
const describe = (m: Model) =>
  [m.name !== m.id ? m.name : null, m.contextWindow ? `حافظه ${tokens(m.contextWindow)}` : null, m.maxOutput ? `خروجی ${tokens(m.maxOutput)}` : null, m.vision ? "تصویر می‌خواند" : null, m.thinking ? "تفکر" : null]
    .filter(Boolean)
    .join("، ");

/**
 * The model of one part, picked from the list the provider's API offers now. The list loads by itself once a key
 * is there, and «به‌روزرسانی لیست» asks again; a name that is not in the list can still be typed.
 */
function ModelPicker({ source, apiKey, value, fallback, onChange, disabled }: { source: string; apiKey: string | null; value: string; fallback: string; onChange: (v: string) => void; disabled: boolean }) {
  const [list, setList] = useState<Model[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const load = useCallback(async () => {
    if (!apiKey?.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ models: Model[] }>("/v1/manage/ai/models", { body: { source, apiKey } });
      setList(r.models);
    } catch (e) {
      setError((e as Error).message || "لیست مدل‌ها گرفته نشد");
    } finally {
      setBusy(false);
    }
  }, [source, apiKey]);
  // A saved key (••••••) loads at once; a typed key once typing stops.
  useEffect(() => {
    setList(null);
    if (!apiKey?.trim() || disabled) return;
    const t = setTimeout(load, apiKey === "••••••" ? 0 : 800);
    return () => clearTimeout(t);
  }, [source, apiKey, disabled, load]);
  const current = list?.find((m) => m.id === (value || fallback));
  const showList = !!list?.length && !typing;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <label className="f">
        <span>مدل (خالی = {fallback})</span>
        {showList ? (
          <select dir="ltr" value={value} onChange={(e) => (e.target.value === "__other" ? setTyping(true) : onChange(e.target.value))}>
            <option value="">{fallback} (پیش‌فرض)</option>
            {value && !list!.some((m) => m.id === value) && <option value={value}>{value} (در لیست نیست)</option>}
            {list!.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id}
                {m.vision ? " · vision" : ""}
              </option>
            ))}
            <option value="__other">نام دیگری…</option>
          </select>
        ) : (
          <input dir="ltr" value={value} maxLength={100} placeholder={fallback} onChange={(e) => onChange(e.target.value)} />
        )}
      </label>
      <div className="row" style={{ alignItems: "center", gap: 8 }}>
        <button type="button" className="btn small" onClick={() => (setTyping(false), void load())} disabled={busy || !apiKey?.trim()}>
          {busy ? "در حال گرفتن لیست…" : "به‌روزرسانی لیست مدل‌ها"}
        </button>
        {typing && list?.length ? (
          <button type="button" className="btn small" onClick={() => setTyping(false)}>
            انتخاب از لیست
          </button>
        ) : null}
        <span className="small muted" role="status">
          {!apiKey?.trim() ? "برای دیدن مدل‌ها اول کلید را وارد کنید." : error ? `لیست گرفته نشد: ${error}` : list ? `${list.length} مدل${current ? ` — ${describe(current)}` : ""}` : ""}
        </span>
      </div>
    </div>
  );
}

/** AI services for translation, article drafting, keyword suggestions and cover images, and the Persian writing rules. */
export default function AiSettingsPage() {
  const me = useMe();
  const s = useApi<Settings>("/v1/manage/ai/settings");
  const act = useAction();
  const [text, setText] = useState<Part | null>(null);
  const [image, setImage] = useState<Part | null>(null);
  const [writing, setWriting] = useState<Writing>({ persian: true, notes: "" });
  const [test, setTest] = useState<Test | null>(null);
  useEffect(() => {
    if (!s.data) return;
    setText(s.data.config.text);
    setImage(s.data.config.image);
    setWriting(s.data.config.writing ?? { persian: true, notes: "" });
  }, [s.data]);
  const write = can(me, "settings.write");

  if (s.error) return <ErrorNote error={s.error} />;
  if (!s.data || !text || !image) return <Loading />;
  const save = () =>
    act.run(async () => {
      await api("/v1/manage/ai/settings", { method: "PUT", body: { text, image, writing } });
      setTest(null);
      s.reload();
    }, "ذخیره شد. ابزارهای هوش مصنوعی در ویرایشگر مجله و صفحهٔ ترجمه فعال شدند.");
  const check = () =>
    act.run(async () => {
      setTest(await api<Test>("/v1/manage/ai/test", { body: {} }));
    });
  const textModel = TEXT.find(([k]) => k === text.provider)?.[2] ?? "";

  return (
    <>
      <PageHead title="هوش مصنوعی" sub="سرویس‌هایی که ترجمهٔ خودکار، نوشتن مقاله، پیشنهاد کلمات کلیدی و ساخت تصویر شاخص از آن‌ها استفاده می‌کنند" />
      <div className="grid" style={{ maxInlineSize: 760 }}>
        <ErrorNote error={act.error} />
        {act.done && (
          <div className="note ok" role="status">
            {act.done}
          </div>
        )}
        <fieldset disabled={!write} className="card" style={{ padding: 0, margin: 0 }}>
          <legend className="sr-only">سرویس متن</legend>
          <div className="card-head">
            <h2>متن: ترجمه، نوشتن مقاله، کلمات کلیدی</h2>
          </div>
          <div className="card-body stack">
            <label className="f">
              <span>سرویس</span>
              <select value={text.provider} onChange={(e) => setText({ ...text, provider: e.target.value })}>
                {TEXT.map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {text.provider === "none" && s.data.env.anthropicKey && <p className="small muted">کلید Claude روی سرور تنظیم شده (ANTHROPIC_API_KEY) و تا سرویس دیگری انتخاب نکنید همان به کار می‌رود.</p>}
            {text.provider !== "none" && (
              <>
                <p className="small muted">{KEY_HELP[text.provider]}</p>
                <label className="f">
                  <span>کلید API</span>
                  <input dir="ltr" type="password" autoComplete="off" value={text.apiKey ?? ""} placeholder="sk-…" onChange={(e) => setText({ ...text, apiKey: e.target.value })} />
                </label>
                <ModelPicker source={text.provider} apiKey={text.apiKey} value={text.model} fallback={textModel} disabled={!write} onChange={(model) => setText({ ...text, model })} />
              </>
            )}
          </div>
        </fieldset>

        <fieldset disabled={!write} className="card" style={{ padding: 0, margin: 0 }}>
          <legend className="sr-only">سرویس تصویر</legend>
          <div className="card-head">
            <h2>تصویر: ساخت تصویر شاخص مقاله</h2>
          </div>
          <div className="card-body stack">
            <label className="f">
              <span>سرویس</span>
              <select value={image.provider} onChange={(e) => setImage({ ...image, provider: e.target.value })}>
                <option value="none">خاموش</option>
                <option value="openai">OpenAI (gpt-image)</option>
              </select>
            </label>
            {image.provider === "openai" && (
              <>
                <p className="small muted">DeepSeek و Claude تصویر نمی‌سازند؛ برای تصویر شاخص کلید OpenAI لازم است (می‌تواند همان کلید بخش متن باشد).</p>
                <label className="f">
                  <span>کلید API</span>
                  <input dir="ltr" type="password" autoComplete="off" value={image.apiKey ?? ""} placeholder="sk-…" onChange={(e) => setImage({ ...image, apiKey: e.target.value })} />
                </label>
                <ModelPicker source="openai-image" apiKey={image.apiKey} value={image.model} fallback="gpt-image-1" disabled={!write} onChange={(model) => setImage({ ...image, model })} />
              </>
            )}
          </div>
        </fieldset>

        <fieldset disabled={!write} className="card" style={{ padding: 0, margin: 0 }}>
          <legend className="sr-only">قواعد فارسی‌نویسی</legend>
          <div className="card-head">
            <h2>قواعد فارسی‌نویسی</h2>
          </div>
          <div className="card-body stack">
            <label className="check">
              <input type="checkbox" checked={writing.persian} onChange={(e) => setWriting({ ...writing, persian: e.target.checked })} />
              <span>متن فارسی هوش مصنوعی بر اساس راهنمای فارسی‌نویسی نوشته شود</span>
            </label>
            <p className="small muted">
              وقتی روشن است، در نوشتن مقاله، پیشنهاد سئو و ترجمه به فارسی این قواعد به هوش مصنوعی داده می‌شود: نثر طبیعی به‌جای «می‌باشد» و عبارت‌های کلیشه‌ای، بدون خط تیره‌ی بلند، نیم‌فاصله، «ی» و «ک» فارسی، عدد فارسی و «گیومه». منبع:{" "}
              <a href="https://github.com/ali2000hos/persian-writing" target="_blank" rel="noreferrer" dir="ltr">
                persian-writing
              </a>
              . ترجمه به انگلیسی و ترکی تغییری نمی‌کند.
            </p>
            <label className="f">
              <span>قواعد اضافه‌ی آراپوش (اختیاری)</span>
              <textarea rows={3} maxLength={2000} value={writing.notes} placeholder="مثلاً: همیشه «تیوپ» بنویس، نه «تیوب»." onChange={(e) => setWriting({ ...writing, notes: e.target.value })} />
            </label>
            <p className="small muted">این قواعد بر قواعد راهنما مقدم‌اند.</p>
          </div>
        </fieldset>

        <p className="small muted">کلیدها رمزنگاری‌شده ذخیره می‌شوند و دیگر نمایش داده نمی‌شوند (•••••• یعنی کلید ذخیره شده است). برای برداشتن کلید، خانه را خالی کنید و ذخیره کنید.</p>
        {write && (
          <div className="row">
            <button type="button" className="btn primary" onClick={save} disabled={act.busy}>
              ذخیره
            </button>
            <button type="button" className="btn" onClick={check} disabled={act.busy}>
              آزمایش اتصال متن
            </button>
          </div>
        )}
        {test && (
          <div className={`note ${test.ok ? "ok" : "warn"}`} role="status">
            {test.ok ? `اتصال درست است (${test.provider}، ${test.model}).` : `اتصال کار نکرد: ${test.error ?? "نامشخص"}`}
          </div>
        )}
      </div>
    </>
  );
}

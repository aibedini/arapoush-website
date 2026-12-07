"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { can, useAction, useApi, useMe } from "@/lib/hooks";
import { ErrorNote, Loading, PageHead } from "@/components/ui";

type Part = { provider: string; apiKey: string | null; model: string };
type Settings = { config: { text: Part; image: Part }; env: { anthropicKey: boolean } };
type Test = { ok: boolean; provider: string | null; model: string | null; error: string | null };

const TEXT: [string, string, string][] = [
  ["none", "خاموش", ""],
  ["anthropic", "Claude (Anthropic)", "claude-opus-5-5"],
  ["deepseek", "DeepSeek", "deepseek-chat"],
  ["openai", "OpenAI (ChatGPT)", "gpt-4.1"],
];
const KEY_HELP: Record<string, string> = {
  anthropic: "کلید از console.anthropic.com ← API Keys. تنها سرویسی که جست‌وجوی وب برای نوشتن مقاله از روی موضوع دارد.",
  deepseek: "کلید از platform.deepseek.com ← API keys. ارزان؛ ترجمه، پیشنهاد کلمات کلیدی و نوشتن مقاله از روی لینک‌ها.",
  openai: "کلید از platform.openai.com ← API keys.",
};

/** AI services for translation, article drafting, keyword suggestions and cover images. */
export default function AiSettingsPage() {
  const me = useMe();
  const s = useApi<Settings>("/v1/manage/ai/settings");
  const act = useAction();
  const [text, setText] = useState<Part | null>(null);
  const [image, setImage] = useState<Part | null>(null);
  const [test, setTest] = useState<Test | null>(null);
  useEffect(() => {
    if (!s.data) return;
    setText(s.data.config.text);
    setImage(s.data.config.image);
  }, [s.data]);
  const write = can(me, "settings.write");

  if (s.error) return <ErrorNote error={s.error} />;
  if (!s.data || !text || !image) return <Loading />;
  const save = () =>
    act.run(async () => {
      await api("/v1/manage/ai/settings", { method: "PUT", body: { text, image } });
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
                <label className="f">
                  <span>مدل (خالی = {textModel})</span>
                  <input dir="ltr" value={text.model} maxLength={100} placeholder={textModel} onChange={(e) => setText({ ...text, model: e.target.value })} />
                </label>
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
                <label className="f">
                  <span>مدل (خالی = gpt-image-1)</span>
                  <input dir="ltr" value={image.model} maxLength={100} placeholder="gpt-image-1" onChange={(e) => setImage({ ...image, model: e.target.value })} />
                </label>
              </>
            )}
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

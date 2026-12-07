"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EFF_DEFAULT_STAGE, fieldAt, getAt, setAt, type Field, type GroupField } from "@arapoush/schema";
import { api, ApiError } from "@/lib/api";
import { canWrite, useMe } from "@/lib/hooks";
import { useEntry } from "@/lib/useEntry";
import { EntryBar } from "../EntryBar";
import { FieldEditor } from "../FieldEditor";
import { ErrorNote, Loading } from "../ui";

const ENTRY = "product.effervescent.page";
const PATH = "/data/stage";
/** The stage's fields in three groups, so the glass, the tube and the tablets are easy to find. */
const GROUPS: { title: string; keys: string[] }[] = [
  { title: "لیوان", keys: ["glass", "glassSize", "glassHeight", "glassWidth", "glassX", "glassZ"] },
  { title: "تیوب", keys: ["tubeScale", "tubeHeight", "tubeDiameter", "tubeX", "tubeY"] },
  { title: "قرص‌ها", keys: ["tabletThickness", "tabletDiameter", "tabletCount", "tabletColor", "speckleColor"] },
];

/**
 * Effervescent tube stage in the 3D studio (E6): the glass, the tube and its tablets sized and placed
 * beside the real page. Sliders move the page's 3D scene at once (through the edit-mode bridge);
 * "Save draft" and "Publish" store them in the effervescent page entry, the same fields the visual
 * editor shows for the page's 3D section.
 */
export function EffStageStudio() {
  const me = useMe();
  const edit = canWrite(me);
  const e = useEntry(ENTRY);
  const schema = e.view.data?.schema;
  const field = useMemo(() => (schema ? (fieldAt(schema, PATH) as GroupField | undefined) : undefined), [schema]);
  const value = ((e.data && getAt(e.data, PATH)) ?? {}) as Record<string, unknown>;
  const orig = ((e.view.data?.draft?.data && getAt(e.view.data.draft.data, PATH)) ?? {}) as Record<string, unknown>;

  // A signed edit-mode preview of the page: the bridge in it passes stage values to the 3D scene.
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [nonce, setNonce] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    let live = true;
    api<{ url: string }>("/v1/manage/preview", { body: { type: ENTRY, locale: "fa" } })
      .then((r) => {
        const u = new URL(r.url);
        u.searchParams.set("edit", "1");
        if (live) setUrl(u.toString());
      })
      .catch((x) => live && setError(x as ApiError));
    return () => {
      live = false;
    };
  }, []);
  const origin = useMemo(() => (url ? new URL(url).origin : ""), [url]);
  const send = useCallback((stage: unknown) => origin && origin !== "null" && frame.current?.contentWindow?.postMessage({ source: "opex-console", type: "stage", stage }, origin), [origin]);

  // Unsaved values reach the page as they change, and again once it (re)loads and is ready.
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => {
    send(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(value), send]);
  useEffect(() => {
    const h = (m: MessageEvent) => {
      if (m.origin !== origin || m.source !== frame.current?.contentWindow || m.data?.source !== "opex-site") return;
      if (m.data.type === "ready") send(valueRef.current);
    };
    addEventListener("message", h);
    return () => removeEventListener("message", h);
  }, [origin, send]);

  if (e.view.error) return <ErrorNote error={e.view.error} />;
  if (!e.data || !field) return <Loading rows={6} />;
  const change = (k: string, v: unknown) => e.setData(setAt(e.data!, PATH, { ...value, [k]: v }));
  const reset = () => e.setData(setAt(e.data!, PATH, { ...EFF_DEFAULT_STAGE }));

  return (
    <div className="eff-studio">
      <EntryBar e={e} type={ENTRY} />
      <div className="eff-studio-body">
        <section className="card eff-studio-fields" aria-label="اندازه و جای لیوان، تیوب و قرص‌ها">
          <div className="card-body stack">
            <p className="small muted">
              اندازه‌ها روی صحنهٔ سه‌بعدی صفحهٔ تیوب قرص جوشان، همین حالا در پیش‌نمایش کنار این فرم دیده می‌شوند. اندازه‌های تیوب فقط برای نمایش است؛ جدول سایزها و رندر سایزها همان میلی‌مترهای واقعی را نشان می‌دهند.
            </p>
            {GROUPS.map((g) => (
              <fieldset key={g.title} className="stack" style={{ gap: 8 }}>
                <legend style={{ fontWeight: 600 }}>{g.title}</legend>
                {g.keys.map((k) => {
                  const f = field.fields[k] as Field | undefined;
                  return f ? <FieldEditor key={k} field={f} name={k} path={`${PATH}/${k}`} value={value[k]} orig={orig[k]} onChange={(v) => change(k, v)} ctx={{ canEdit: edit, superAdmin: me?.role === "super_admin" }} /> : null;
                })}
              </fieldset>
            ))}
            {edit && (
              <div className="row">
                <button type="button" className="btn sm ghost" onClick={reset}>
                  برگرداندن به اندازه‌های اولیه
                </button>
                <button type="button" className="btn sm ghost" onClick={() => setNonce((n) => n + 1)}>
                  بارگذاری دوبارهٔ پیش‌نمایش
                </button>
              </div>
            )}
          </div>
        </section>
        <div className="eff-studio-preview">
          <ErrorNote error={error} />
          {url ? <iframe key={`${url}-${nonce}`} ref={frame} title="پیش‌نمایش صفحهٔ تیوب قرص جوشان" src={url} /> : !error && <Loading rows={8} />}
        </div>
      </div>
    </div>
  );
}

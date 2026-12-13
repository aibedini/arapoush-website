"use client";

import { useEffect, useRef, useState } from "react";
import type { Device } from "@arapoush/schema";
import { api, ApiError } from "@/lib/api";
import { ErrorNote, Loading } from "@/components/ui";
import { DEVICE_SIZE } from "./model";

/**
 * The real home page hero with the saved draft, at the width of the device being edited. The
 * builder's stage is a close drawing for arranging; this frame is the site itself. It reloads each
 * time the draft is saved (`version`).
 */
export function LivePreview({ device, locale, version }: { device: Device; locale: "fa" | "en" | "tr"; version: number }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [W, H] = DEVICE_SIZE[device];
  useEffect(() => {
    setUrl(null);
    setError(null);
    api<{ url: string }>("/v1/manage/preview", { body: { type: "page.home.hero", locale } })
      .then((r) => setUrl(r.url))
      .catch(setError);
  }, [locale]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);
  return (
    <section className="ss-live" aria-label="نمای دقیق سایت">
      <h3 className="small" style={{ margin: 0 }}>
        نمای دقیق سایت (پیش‌نویس ذخیره‌شده)
      </h3>
      <ErrorNote error={error} />
      <div ref={box} dir="ltr" className="ss-live-frame" style={{ blockSize: H * scale }}>
        {!url ? <Loading rows={3} /> : <iframe key={version} title="نمای دقیق اسلایدر روی سایت" src={url} style={{ width: W, height: H, transform: `scale(${scale})` }} sandbox="allow-scripts allow-same-origin" />}
      </div>
    </section>
  );
}

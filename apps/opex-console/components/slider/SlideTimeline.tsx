"use client";

import { useRef } from "react";
import type { Layer } from "@arapoush/schema";

type Anim = NonNullable<Layer["animation"]>;
const round = (n: number) => Math.round(n * 20) / 20;
const fa = (n: number) => n.toLocaleString("fa", { maximumFractionDigits: 2 });

/**
 * Timeline of a slide's layer entrances (phase 6): one bar per layer from its delay to the end of
 * its entrance, on the slide's own time. Drag a bar to change when it starts, its end to change how
 * long it takes. Keyboard: arrows move the start by 0.1 s, Shift + arrows change the length.
 */
export function SlideTimeline({ layers, seconds, selected, onSelect, onChange, onStart, canEdit, label }: { layers: Layer[]; seconds: number; selected: string[]; onSelect: (key: string) => void; onChange: (key: string, anim: Anim, merge?: boolean) => void; onStart?: () => void; canEdit: boolean; label: (l: Layer) => string }) {
  const track = useRef<HTMLDivElement>(null);
  const end = Math.max(seconds, ...layers.map((l) => (l.animation?.delay ?? 0) + (l.animation?.duration ?? 0.8) + 0.5));
  const pct = (t: number) => `${(t / end) * 100}%`;
  const ticks = Array.from({ length: Math.floor(end) + 1 }, (_, i) => i);

  const drag = (e: React.PointerEvent, l: Layer, mode: "move" | "size") => {
    if (!canEdit || !track.current) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(l.key);
    const rect = track.current.getBoundingClientRect();
    const rtl = getComputedStyle(track.current).direction === "rtl";
    const a0 = { delay: l.animation?.delay ?? 0, duration: l.animation?.duration ?? 0.8 };
    const x0 = e.clientX;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    // One undo step for the whole drag.
    onStart?.();
    const onMove = (ev: PointerEvent) => {
      const dt = (((ev.clientX - x0) * (rtl ? -1 : 1)) / rect.width) * end;
      const next = mode === "move" ? { delay: round(Math.min(10, Math.max(0, a0.delay + dt))) } : { duration: round(Math.min(5, Math.max(0.1, a0.duration + dt))) };
      onChange(l.key, { ...l.animation, ...next }, true);
    };
    const onUp = () => {
      target.removeEventListener("pointermove", onMove);
      target.removeEventListener("pointerup", onUp);
    };
    target.addEventListener("pointermove", onMove);
    target.addEventListener("pointerup", onUp);
  };
  const onKey = (e: React.KeyboardEvent, l: Layer) => {
    if (!canEdit || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const by = (e.key === "ArrowRight" ? 0.1 : -0.1) * (rtl ? -1 : 1);
    const a = l.animation ?? {};
    if (e.shiftKey) onChange(l.key, { ...a, duration: round(Math.min(5, Math.max(0.1, (a.duration ?? 0.8) + by))) });
    else onChange(l.key, { ...a, delay: round(Math.min(10, Math.max(0, (a.delay ?? 0) + by))) });
  };

  if (!layers.length) return null;
  return (
    <section className="tl" aria-label="تایم‌لاین انیمیشن لایه‌ها">
      <div className="tl-head small">
        <b>تایم‌لاین</b>
        <span className="muted">میله را بکشید تا زمان شروع عوض شود؛ لبهٔ آن را بکشید تا مدت. کلیدهای جهت: شروع، Shift + جهت: مدت.</span>
      </div>
      <div className="tl-grid">
        <span />
        <div className="tl-ruler" aria-hidden>
          {ticks.map((t) => (
            <span key={t} style={{ insetInlineStart: pct(t) }}>
              {fa(t)}
            </span>
          ))}
          <span className="tl-slide-end" style={{ insetInlineStart: pct(seconds) }} title="پایان اسلاید" />
        </div>
        {layers.map((l, i) => {
          const a = l.animation ?? {};
          const delay = a.delay ?? 0;
          const duration = a.type === "none" ? 0.1 : (a.duration ?? 0.8);
          const on = selected.includes(l.key);
          return (
            <div key={l.key} className="tl-row" data-on={on || undefined}>
              <button type="button" className="tl-name small" onClick={() => onSelect(l.key)} aria-pressed={on}>
                {label(l)}
              </button>
              <div className="tl-track" ref={i === 0 ? track : undefined}>
                <span
                  role="slider"
                  tabIndex={0}
                  aria-label={`${label(l)}: شروع ${fa(delay)} ثانیه، مدت ${fa(duration)} ثانیه`}
                  aria-valuemin={0}
                  aria-valuemax={10}
                  aria-valuenow={delay}
                  aria-valuetext={`شروع ${fa(delay)} ثانیه، مدت ${fa(duration)} ثانیه`}
                  className="tl-bar"
                  data-loop={a.loop && a.loop !== "none" ? "" : undefined}
                  style={{ insetInlineStart: pct(delay), inlineSize: pct(duration) }}
                  onPointerDown={(e) => drag(e, l, "move")}
                  onKeyDown={(e) => onKey(e, l)}
                >
                  <span className="tl-size" onPointerDown={(e) => drag(e, l, "size")} aria-hidden />
                </span>
                {a.loop && a.loop !== "none" && <span className="tl-loop" style={{ insetInlineStart: `calc(${pct(delay + duration)})` }} aria-hidden />}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

"use client";

import { SLIDE_TEMPLATES, type SavedSlide, type Slide } from "@arapoush/schema";
import { Trash } from "@phosphor-icons/react";
import { Dialog } from "@/components/ui";
import { previewSrc } from "@/lib/api";
import { L } from "./model";

/** What the studio can do with the shared library (phase 4). Without it only the built-in templates show. */
export type SlideLibraryApi = { saved: SavedSlide[]; save: (slide: Slide, name: string) => void; remove: (id: string) => void };

function Thumb({ slide, name }: { slide: Slide; name: string }) {
  const bg = slide.background?.image?.src;
  const title = L(slide.copy?.title, "fa").split("\n")[0];
  return (
    <span className="sl-thumb" style={{ background: slide.background?.color ?? "#efe7dd", color: slide.tone === "dark" ? "#fff" : "#0e2b46" }}>
      {bg && <img src={previewSrc(bg)} alt="" />}
      <span className="sl-thumb-title">{slide.copy?.hidden ? (slide.layers?.length ? `${slide.layers.length} لایه` : "") : title}</span>
      <span className="sl-name">{name}</span>
    </span>
  );
}

/**
 * «اسلاید تازه»: a blank slide, a built-in template, or a slide saved to the library. Saved slides
 * can be removed here (the slides already on the page are not touched).
 */
export function SlideLibrary({ open, onClose, onPick, library, canEdit }: { open: boolean; onClose: () => void; onPick: (make: (key: string) => Slide) => void; library?: SlideLibraryApi; canEdit: boolean }) {
  return (
    <Dialog open={open} onClose={onClose} title="اسلاید تازه" wide>
      <h3 className="small muted">قالب‌های آماده</h3>
      <div className="sl-grid">
        {SLIDE_TEMPLATES.map((t) => (
          <button key={t.id} type="button" className="sl-tile" onClick={() => onPick(t.make)}>
            <Thumb slide={t.make("preview")} name={t.name} />
          </button>
        ))}
      </div>
      <h3 className="small muted">ذخیره‌شده در کتابخانه</h3>
      {!library?.saved.length ? (
        <p className="small muted">هنوز اسلایدی ذخیره نشده؛ با دکمهٔ «ذخیره در کتابخانه» کنار هر اسلاید، آن را برای بعد نگه دارید.</p>
      ) : (
        <div className="sl-grid">
          {library.saved.map((s) => (
            <span key={s.id} className="sl-saved">
              <button type="button" className="sl-tile" onClick={() => onPick((key) => ({ ...structuredClone(s.slide), key, name: s.name }))}>
                <Thumb slide={s.slide} name={s.name} />
              </button>
              {canEdit && (
                <button type="button" className="btn ghost icon-btn sm danger" aria-label={`حذف «${s.name}» از کتابخانه`} onClick={() => library.remove(s.id)}>
                  <Trash size={15} aria-hidden />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </Dialog>
  );
}

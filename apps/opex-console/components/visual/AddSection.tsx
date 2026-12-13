"use client";

import { useState } from "react";
import type { LayoutSection, SavedSection } from "@arapoush/schema";
import { Trash } from "@phosphor-icons/react";
import { Dialog } from "@/components/ui";

/** Blocks of another page that can be copied here. `null` while they load. */
export type OtherPage = { key: string; label: string; blocks: LayoutSection[] };

const titleOf = (s: { props?: LayoutSection["props"] }, fallback: string) => {
  const t = s.props?.title;
  return (t && typeof t === "object" ? (t as Record<string, string>).fa : "") || fallback;
};

/**
 * «افزودن بخش» (phases 3–4): a new block, a block saved to the library, or a copy of a block on
 * another page. A copy is independent: changing it later does not change the original.
 */
export function AddSection({
  open,
  onClose,
  children,
  saved,
  onAdd,
  onRemoveSaved,
  others,
  onLoadOthers,
  labelOf,
  canEdit,
}: {
  open: boolean;
  onClose: () => void;
  /** The grid of new block kinds. */
  children: React.ReactNode;
  saved: SavedSection[];
  onAdd: (section: Pick<LayoutSection, "type" | "props" | "look">) => void;
  onRemoveSaved: (id: string) => void;
  others: OtherPage[] | null;
  onLoadOthers: () => void;
  labelOf: (type: string) => string;
  canEdit: boolean;
}) {
  const [tab, setTab] = useState<"new" | "saved" | "pages">("new");
  const pick = (t: typeof tab) => {
    setTab(t);
    if (t === "pages" && !others) onLoadOthers();
  };
  const tabs = [
    { id: "new", label: "بلوک تازه" },
    { id: "saved", label: `کتابخانه (${saved.length.toLocaleString("fa")})` },
    { id: "pages", label: "از صفحه‌های دیگر" },
  ] as const;
  return (
    <Dialog open={open} onClose={onClose} title="افزودن بخش" wide>
      <div className="loc-tabs" role="tablist" aria-label="منبع بخش" style={{ marginBlockEnd: 12 }}>
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" id={`add-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`add-panel-${t.id}`} onClick={() => pick(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`add-panel-${tab}`} aria-labelledby={`add-tab-${tab}`}>
        {tab === "new" && children}
        {tab === "saved" &&
          (saved.length ? (
            <ul className="lib-list">
              {saved.map((s) => (
                <li key={s.id}>
                  <button type="button" className="btn ghost" onClick={() => onAdd(structuredClone(s.section))}>
                    <b>{s.name}</b> <span className="small muted">{labelOf(s.section.type)}</span>
                  </button>
                  {canEdit && (
                    <button type="button" className="btn ghost icon-btn sm danger" aria-label={`حذف «${s.name}» از کتابخانه`} onClick={() => onRemoveSaved(s.id)}>
                      <Trash size={15} aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="small muted">هنوز بخشی ذخیره نشده. در فهرست بخش‌ها، دکمهٔ «ذخیره در کتابخانه» کنار هر بلوک آن را برای همهٔ صفحه‌ها نگه می‌دارد.</p>
          ))}
        {tab === "pages" &&
          (!others ? (
            <p className="small muted" role="status">
              در حال خواندن صفحه‌ها…
            </p>
          ) : others.every((o) => !o.blocks.length) ? (
            <p className="small muted">صفحه‌های دیگر هنوز بلوکی ندارند.</p>
          ) : (
            others
              .filter((o) => o.blocks.length)
              .map((o) => (
                <section key={o.key}>
                  <h3 className="small muted">{o.label}</h3>
                  <ul className="lib-list">
                    {o.blocks.map((b) => (
                      <li key={b.id}>
                        <button type="button" className="btn ghost" onClick={() => onAdd({ type: b.type, props: structuredClone(b.props), look: b.look && structuredClone(b.look) })}>
                          <b>{titleOf(b, labelOf(b.type))}</b> <span className="small muted">{labelOf(b.type)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
          ))}
      </div>
    </Dialog>
  );
}

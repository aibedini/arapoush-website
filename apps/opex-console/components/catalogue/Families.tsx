"use client";

import { useId, useState } from "react";
import { Plus, Trash } from "@phosphor-icons/react";
import { CLOSURE_MODELS, ID_RE, SHAPE_MODELS, familyOptions, familyUses, freshId, locName, type Catalogue, type FamilyDef } from "./model";

/**
 * The 3D family of a shape or closure: a built-in one, or a title operators add (e.g. «نازل»). A new
 * title names the built-in geometry it is drawn like until a studio assembly is linked to it.
 */
export function FamilySelect({ cat, of, value, onChange, set, disabled, label, hintId }: {
  cat: Catalogue;
  of: FamilyDef["of"];
  value: string;
  onChange: (id: string) => void;
  set: (fn: (c: Catalogue) => Catalogue) => void;
  disabled?: boolean;
  label: string;
  hintId?: string;
}) {
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [fa, setFa] = useState("");
  const [en, setEn] = useState("");
  const builtins = of === "shape" ? SHAPE_MODELS : CLOSURE_MODELS;
  const [base, setBase] = useState<string>(builtins[0]!.id);
  const options = familyOptions(cat, of);
  const custom = (cat.families ?? []).filter((f) => f.of === of);
  const taken = [...builtins.map((b) => b.id as string), ...(cat.families ?? []).map((f) => f.id)];
  const slug = (en || fa)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const newId = freshId(ID_RE.test(slug) ? slug.slice(0, 40) : `${of}-family`, taken);

  const add = () => {
    if (!fa.trim()) return;
    const f: FamilyDef = { id: newId, name: { fa: fa.trim(), ...(en.trim() ? { en: en.trim() } : {}) }, of, base };
    set((c) => ({ ...c, families: [...(c.families ?? []), f] }));
    onChange(f.id);
    setAdding(false);
    setFa("");
    setEn("");
  };

  return (
    <div className="f cm-family">
      <label htmlFor={`${id}-s`}>{label}</label>
      <div className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
        <select id={`${id}-s`} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-describedby={hintId}>
          <optgroup label="پیش‌فرض">
            {options
              .filter((o) => !o.custom)
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.fa}
                </option>
              ))}
          </optgroup>
          {options.some((o) => o.custom) && (
            <optgroup label="عنوان‌های شما">
              {options
                .filter((o) => o.custom)
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.fa}
                  </option>
                ))}
            </optgroup>
          )}
          {!options.some((o) => o.id === value) && <option value={value}>{value} (تعریف نشده)</option>}
        </select>
        <button type="button" className="btn sm" disabled={disabled} aria-expanded={adding} aria-controls={`${id}-add`} onClick={() => setAdding((a) => !a)}>
          <Plus size={14} aria-hidden /> عنوان تازه
        </button>
      </div>
      {adding && (
        <div id={`${id}-add`} className="cm-family-add stack" role="group" aria-label="عنوان سه‌بعدی تازه">
          <div className="cm-grid-3">
            <label className="f">
              <span>نام فارسی</span>
              <input value={fa} maxLength={80} placeholder="نازل" onChange={(e) => setFa(e.target.value)} />
            </label>
            <label className="f">
              <span>نام انگلیسی</span>
              <input dir="ltr" value={en} maxLength={80} placeholder="Nozzle" onChange={(e) => setEn(e.target.value)} />
            </label>
            <label className="f">
              <span>تا پیش از لینک استودیو شبیه</span>
              <select value={base} onChange={(e) => setBase(e.target.value)}>
                {builtins.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.fa}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            شناسه: <code dir="ltr">{newId}</code>. مدل واقعی این عنوان را در زبانهٔ «مدل‌های سه‌بعدی» به یک مونتاژ استودیو لینک کنید؛ تا آن زمان شبیه «{builtins.find((b) => b.id === base)?.fa}» کشیده می‌شود.
          </p>
          <div className="row">
            <button type="button" className="btn sm primary" disabled={!fa.trim()} onClick={add}>
              افزودن و انتخاب
            </button>
            <button type="button" className="btn sm ghost" onClick={() => setAdding(false)}>
              انصراف
            </button>
          </div>
        </div>
      )}
      {custom.length > 0 && (
        <ul className="cm-family-list small" aria-label="عنوان‌های افزوده‌شده">
          {custom.map((f) => {
            const used = familyUses(cat, f);
            return (
              <li key={f.id}>
                <span>
                  {locName(f.name, f.id)} <span className="muted">({builtins.find((b) => b.id === f.base)?.fa ?? f.base})</span>
                </span>
                <button
                  type="button"
                  className="btn sm ghost"
                  disabled={disabled || used.length > 0}
                  title={used.length ? `در استفاده: ${used.join("، ")}` : undefined}
                  aria-label={`حذف عنوان ${locName(f.name, f.id)}`}
                  onClick={() => set((c) => ({ ...c, families: (c.families ?? []).filter((x) => x.id !== f.id) }))}
                >
                  <Trash size={14} aria-hidden /> حذف
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

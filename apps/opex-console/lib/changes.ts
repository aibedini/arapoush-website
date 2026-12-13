import { faLabel } from "@/components/FieldEditor";
import { LOCALE_LABEL } from "./fa";

/** One field-level change between two revisions (GET /v1/manage/diff). */
export type Change = { op: "add" | "remove" | "replace" | string; path: string; old?: unknown; new?: unknown };

export const OP_LABEL: Record<string, string> = { add: "افزوده", remove: "حذف‌شده", replace: "تغییر" };

/** A value cut to one readable line. */
export const short = (v: unknown, max = 140) => {
  if (v === undefined || v === null) return "—";
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > max ? s.slice(0, max) + "…" : s;
};

/**
 * A field path (`/slider/slides[id=s1]/copy/title@fa`) as words an operator reads:
 * «slider › slides (s1) › copy › عنوان · فارسی». Field names use the console's Persian labels.
 */
export function describePath(path: string): string {
  const [body, loc] = path.split("@");
  const parts = (body ?? "")
    .split("/")
    .filter(Boolean)
    .map((seg) => {
      if (seg === "#order") return "ترتیب";
      const m = /^([^[\]#]+)?((?:\[[^\]]+\])*)(#order)?$/.exec(seg);
      if (!m) return seg;
      const name = m[1] ? faLabel(m[1]) : "";
      const idx = [...(m[2] ?? "").matchAll(/\[(?:id=|key=)?([^\]]+)\]/g)].map((x) => (/^\d+$/.test(x[1]!) ? String(Number(x[1]) + 1) : x[1]!));
      return [name, idx.length ? `(${idx.join("، ")})` : "", m[3] ? "ترتیب" : ""].filter(Boolean).join(" ");
    });
  const text = parts.join(" › ") || "کل محتوا";
  return loc ? `${text} · ${LOCALE_LABEL[loc] ?? loc}` : text;
}

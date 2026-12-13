import type { Field, GroupField } from "@arapoush/schema";
import { describePath } from "@/lib/changes";
import { LOCALE_LABEL } from "@/lib/fa";

/** One finding of the pre-publish check (phase 7). Warnings never block publishing. */
export type Finding = { path: string; where: string; text: string };

const LOCALES = ["fa", "en", "tr"] as const;
const filled = (v: unknown) => typeof v === "string" && v.trim().length > 0;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Checks an entry's draft before publishing: missing translations next to a filled language, block
 * pictures without a description (alt), buttons with a label but no link, and search titles and
 * descriptions outside the lengths search engines show.
 */
export function checkContent(schema: GroupField, data: Record<string, unknown>): Finding[] {
  const out: Finding[] = [];
  const add = (path: string, text: string) => out.push({ path, where: describePath(path), text });
  const walk = (f: Field | undefined, v: unknown, p: string) => {
    if (!f || v === undefined || v === null) return;
    switch (f.kind) {
      case "text": {
        if (!f.localized || !isObj(v)) return;
        const any = LOCALES.filter((l) => filled(v[l]));
        if (!any.length) return;
        const missing = LOCALES.filter((l) => !filled(v[l]));
        if (missing.length) add(p, `ترجمهٔ ${missing.map((l) => LOCALE_LABEL[l] ?? l).join(" و ")} خالی است.`);
        if (/\/meta\/title$/.test(p))
          for (const l of any) if (String(v[l]).length > 60) add(`${p}@${l}`, `عنوان جست‌وجو (${LOCALE_LABEL[l] ?? l}) ${String(v[l]).length} نویسه است؛ گوگل حدود ۶۰ نویسه نشان می‌دهد.`);
        if (/\/meta\/description$/.test(p))
          for (const l of any) {
            const n = String(v[l]).length;
            if (n > 160 || n < 50) add(`${p}@${l}`, `توضیح جست‌وجو (${LOCALE_LABEL[l] ?? l}) ${n} نویسه است؛ بهتر است بین ۵۰ تا ۱۶۰ باشد.`);
          }
        return;
      }
      case "group": {
        if (!isObj(v)) return;
        // A button or link with a label but nowhere to go.
        const label = v.label ?? v.text;
        if ("href" in f.fields && (isObj(label) ? LOCALES.some((l) => filled(label[l])) : filled(label)) && !filled(v.href) && !filled(v.form) && !v.action)
          add(`${p}/href`, "دکمه متن دارد ولی پیوند ندارد.");
        for (const [k, c] of Object.entries(f.fields)) walk(c, v[k], `${p}/${k}`);
        // A picture in a page-builder block without a description, unless a caption or name says it.
        for (const [k, c] of Object.entries(f.fields))
          if (c.kind === "image" && /\/props\b/.test(p) && isObj(v[k]) && filled((v[k] as { src?: unknown }).src)) {
            const alt = (v[k] as { alt?: unknown }).alt;
            const said = [alt, v.caption, v.name].some((x) => isObj(x) && filled(x.fa));
            if (!said) add(`${p}/${k}`, "تصویر توضیح (alt) ندارد؛ برای نابینایان و گوگل یک توضیح کوتاه بنویسید.");
          }
        return;
      }
      case "list":
        if (Array.isArray(v)) v.forEach((x, i) => walk(f.of, x, `${p}[${isObj(x) && typeof x.id === "string" ? `id=${x.id}` : i}]`));
        return;
      case "map":
        if (isObj(v)) for (const [k, x] of Object.entries(v)) walk(f.of, x, `${p}/${k}`);
        return;
      default:
        return;
    }
  };
  walk(schema, data, "");
  return out;
}

/** Findings that touch what changed (a finding inside a changed part, or a changed part inside it). */
export function findingsFor(changedPaths: string[], all: Finding[]): Finding[] {
  const bare = (p: string) => p.split("@")[0]!.replace(/#order$/, "");
  const changed = changedPaths.map(bare);
  return all.filter((f) => {
    const p = bare(f.path);
    return changed.some((c) => p === c || p.startsWith(`${c}/`) || p.startsWith(`${c}[`) || c.startsWith(`${p}/`) || c.startsWith(`${p}[`) || c.startsWith(`${p}@`));
  });
}

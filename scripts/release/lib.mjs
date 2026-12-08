// Shared helpers for the release notes in packages/schema/releases.json (see docs/releases.md).
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const root = path.resolve(import.meta.dirname, "../..");
export const FILE = "packages/schema/releases.json";
/** Where the notes lived before (base branches from before the move). */
export const OLD_FILES = ["apps/opex-console/lib/releases.json"];
export const TYPES = ["feat", "fix", "perf", "docs", "chore"];

export const read = (text = readFileSync(path.join(root, FILE), "utf8")) => JSON.parse(text);
export const write = (data) => writeFileSync(path.join(root, FILE), JSON.stringify(data, null, 2) + "\n");

export const parse = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v ?? "");
  if (!m) throw new Error(`"${v}" is not a version like 1.4.2`);
  return m.slice(1).map(Number);
};
export const compare = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};
export const bump = (v, part = "patch") => {
  const [ma, mi, pa] = parse(v);
  return part === "major" ? `${ma + 1}.0.0` : part === "minor" ? `${ma}.${mi + 1}.0` : `${ma}.${mi}.${pa + 1}`;
};

/** Problems in the file: versions newest first and strictly decreasing, dates, at least one change each. */
export function problems(data) {
  const out = [];
  const list = data?.releases;
  if (!Array.isArray(list) || !list.length) return ["releases must be a non-empty list"];
  list.forEach((r, i) => {
    const at = `releases[${i}] (${r?.version})`;
    try {
      parse(r.version);
    } catch (e) {
      out.push(`${at}: ${e.message}`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date ?? "")) out.push(`${at}: date must be YYYY-MM-DD`);
    if (!r.title?.trim()) out.push(`${at}: title is empty`);
    if (!Array.isArray(r.changes) || !r.changes.length) out.push(`${at}: needs at least one change`);
    for (const c of r.changes ?? []) {
      if (!TYPES.includes(c.type)) out.push(`${at}: change type "${c.type}" is not one of ${TYPES.join(", ")}`);
      if (!c.text?.trim()) out.push(`${at}: a change has no text`);
      if (c.pr !== undefined && !Number.isInteger(c.pr)) out.push(`${at}: pr must be a number`);
    }
    if (i > 0) {
      try {
        if (compare(list[i - 1].version, r.version) <= 0) out.push(`${at}: must be lower than ${list[i - 1].version} (newest first)`);
      } catch {}
    }
  });
  return out;
}

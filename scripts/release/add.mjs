#!/usr/bin/env node
// `pnpm release "متن تغییر" ["تغییر دوم" …] [--type fix] [--pr 28] [--title "عنوان"] [--minor|--major]`
// Adds the next release (patch by default) to the top of apps/opex-console/lib/releases.json.
// Every PR into main does this once (CI checks it); write the text in Persian, for operators.
import { parseArgs } from "node:util";
import { FILE, TYPES, bump, problems, read, write } from "./lib.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    type: { type: "string", default: "feat" },
    pr: { type: "string" },
    title: { type: "string" },
    minor: { type: "boolean", default: false },
    major: { type: "boolean", default: false },
  },
});
if (!positionals.length) {
  console.error('Usage: pnpm release "متن تغییر" ["تغییر دوم" …] [--type feat|fix|perf|docs|chore] [--pr N] [--title "…"] [--minor]');
  process.exit(1);
}
if (!TYPES.includes(values.type)) {
  console.error(`--type must be one of ${TYPES.join(", ")}`);
  process.exit(1);
}
const data = read();
const version = bump(data.releases[0].version, values.major ? "major" : values.minor ? "minor" : "patch");
const pr = values.pr ? Number(values.pr) : undefined;
const changes = positionals.map((text) => ({ type: values.type, ...(pr ? { pr } : {}), text: text.trim() }));
data.releases.unshift({ version, date: new Date().toISOString().slice(0, 10), title: values.title?.trim() || changes[0].text, changes });
const bad = problems(data);
if (bad.length) {
  console.error(bad.join("\n"));
  process.exit(1);
}
write(data);
console.log(`${FILE}: v${version}`);

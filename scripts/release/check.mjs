#!/usr/bin/env node
// CI (pull requests into main): the release notes are valid, and the PR raises the version above the
// base branch's, so every merge ships a new version. Usage: node scripts/release/check.mjs <base-ref>
// Prints the version for the release workflow with `--current`.
import { execFileSync } from "node:child_process";
import { FILE, OLD_FILES, compare, problems, read, root } from "./lib.mjs";

const data = read();
const bad = problems(data);
if (bad.length) {
  console.error(`${FILE} is not valid:\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
const head = data.releases[0].version;
if (process.argv[2] === "--current") {
  console.log(head);
  process.exit(0);
}
const base = process.argv[2];
if (!base) {
  console.log(`${FILE}: valid, v${head}`);
  process.exit(0);
}
let baseVersion = "0.0.0";
// The notes moved from the console to packages/schema (the API serves them too); a base from before
// the move still has them at the old place.
for (const file of [FILE, ...OLD_FILES]) {
  try {
    baseVersion = read(execFileSync("git", ["show", `${base}:${file}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })).releases[0].version;
    break;
  } catch {
    // Not there: try the next place; with none the base has no release notes and any valid version passes.
  }
}
if (compare(head, baseVersion) <= 0) {
  console.error(
    `This PR does not raise the version (base v${baseVersion}, here v${head}).\n` +
      `Add this PR's release: pnpm release "متن تغییر به فارسی" --type feat|fix --pr <number>\n` +
      `(If main moved on, rebase first so the new version follows the latest one.)`,
  );
  process.exit(1);
}
console.log(`v${baseVersion} → v${head}`);

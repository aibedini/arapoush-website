import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

// Every 3D model the site ships is meshopt-compressed with filters (`pnpm assets:models`), so a raw
// export dropped into public/models can't slow the pages down unnoticed.
const dir = path.join(import.meta.dirname, "../public/models");
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : [path.join(d, f)]));

test("public 3D models are compressed", () => {
  const glbs = walk(dir).filter((f) => f.endsWith(".glb"));
  assert.ok(glbs.length > 0);
  for (const f of glbs) {
    const buf = readFileSync(f);
    const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8")) as { extensionsUsed?: string[]; bufferViews?: { extensions?: { EXT_meshopt_compression?: { filter?: string } } }[] };
    const rel = path.relative(dir, f);
    assert.ok(json.extensionsUsed?.includes("EXT_meshopt_compression"), `${rel}: run pnpm assets:models`);
    assert.ok(json.bufferViews?.some((v) => v.extensions?.EXT_meshopt_compression?.filter), `${rel}: run pnpm assets:models`);
  }
});

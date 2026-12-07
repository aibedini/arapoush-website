#!/usr/bin/env node
/**
 * Compresses the site's own 3D models (apps/web/public/models/**.glb) the way OPEX compresses
 * uploads (apps/opex-api/src/catalogue/cad.ts): duplicates merged, unused data pruned, textures to
 * WebP and meshopt "high" (14-bit positions, octahedral normals). Run it after adding or replacing a
 * model: `pnpm assets:models`. `--check` only reports files that still need it (the web tests check
 * the same thing).
 */
import { createRequire } from "node:module";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// glTF Transform, meshoptimizer and sharp are dependencies of the OPEX API.
const need = createRequire(path.join(root, "apps/opex-api/package.json"));
const { NodeIO, Logger } = need("@gltf-transform/core");
const { ALL_EXTENSIONS } = need("@gltf-transform/extensions");
const { dedup, meshopt, prune, textureCompress } = need("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder } = need("meshoptimizer");
const sharp = need("sharp");

const check = process.argv.includes("--check");
const dir = path.join(root, "apps/web/public/models");
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : [path.join(d, f)]));

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

let pending = 0;
for (const file of walk(dir).filter((f) => f.endsWith(".glb"))) {
  const rel = path.relative(root, file);
  const before = readFileSync(file);
  const doc = await io.readBinary(new Uint8Array(before));
  const filtered = JSON.stringify(doc.getRoot().listExtensionsUsed().map((e) => e.extensionName)).includes("EXT_meshopt_compression") && glbUsesFilters(before);
  if (check) {
    if (!filtered) (pending++, console.log(`needs compression: ${rel}`));
    continue;
  }
  if (doc.getRoot().listTextures().length) await doc.transform(textureCompress({ encoder: sharp, targetFormat: "webp", quality: 90, resize: [2048, 2048] }));
  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
  const after = await io.writeBinary(doc);
  if (after.length < before.length) writeFileSync(file, after);
  console.log(`${rel}: ${before.length} → ${Math.min(after.length, before.length)} bytes`);
}
if (check && pending) process.exit(1);

/** True when a meshopt-compressed GLB uses its filters (what level "high" writes). */
function glbUsesFilters(buf) {
  const len = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + len).toString("utf8"));
  return (json.bufferViews ?? []).some((v) => v.extensions?.EXT_meshopt_compression?.filter);
}

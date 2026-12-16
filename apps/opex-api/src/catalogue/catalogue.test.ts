import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { as, signIn, stepUp, testApp } from "../testing.ts";
import { readXlsx } from "./xlsx.ts";

const fixture = (name: string) => ({ name: `${name}.xlsx`, data: readFileSync(new URL(`./fixtures/${name}.xlsx`, import.meta.url)).toString("base64") });
const URL_ = "/v1/manage/catalogue/tube/import";

test("the xlsx reader returns the chart grid (shared strings, numbers, first sheet)", () => {
  const grid = readXlsx(readFileSync(new URL("./fixtures/oval.xlsx", import.meta.url)));
  const head = grid.findIndex((r) => r?.some((c) => c !== null));
  assert.equal(grid[head]![1], "بیضی");
  assert.deepEqual(grid[head + 1]!.slice(2, 6), [30, 72, 20, "اووال پیچی"]);
  assert.throws(() => readXlsx(new TextEncoder().encode("not a zip")), /NOT_XLSX/);
});

test("chart import: preview, apply as a draft, idempotent, guarded", async () => {
  const t = await testApp({ DELIVERY_TOKEN: "test-delivery-token-0123456789abcdef" }, { seed: true });
  try {
    const op = await signIn(t.app, t, "operator");
    const entry = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.tube.catalogue", headers: { cookie: op.cookie } })).json();
    const data = structuredClone(entry.draft.data);
    // Someone edited the draft by hand: a wrong volume and a cap that does not fit oval Ø50.
    data.shapes.find((s: { id: string }) => s.id === "oval").sizes["50"][0].ml = 999;
    data.closures.find((c: { id: string }) => c.id === "ovalScrew").compat.oval["50"] = "chart";
    const saved = await t.app.inject({ method: "PUT", url: "/v1/manage/entries/product.tube.catalogue", headers: as(op), payload: { data, base_revision_id: entry.draft.id } });
    assert.equal(saved.statusCode, 200, saved.body);
    const base = saved.json().revision.id;

    // Preview: the chart puts both back and says what it would change; nothing is saved.
    const preview = await t.app.inject({ method: "POST", url: URL_, headers: as(op), payload: { files: [fixture("oval")] } });
    assert.equal(preview.statusCode, 200, preview.body);
    const p = preview.json();
    assert.deepEqual(p.charts[0], { file: "oval.xlsx", shape: "oval", diameters: [30, 35, 40, 50], sizes: 31, closures: ["اووال پیچی", "سوپر اووال", "اووال نازل چشمی", "اووال فیلیپ تاپ پیچی", "اووال  موشکی".replace(/\s+/g, " ")] });
    assert.ok(p.changes.some((c: { path: string; new: unknown }) => c.path.endsWith("/sizes/50[0]/ml") && c.new === 100));
    assert.ok(p.changes.some((c: { path: string; op: string }) => c.path.includes("closures[id=ovalScrew]/compat/oval/50") && c.op === "remove"));
    assert.ok(p.warnings.some((w: string) => w.includes("twice")), "the duplicated colour in the chart is flagged");
    assert.equal(p.revision, null);
    assert.equal(p.base_revision_id, base);

    // Applying against a stale draft is refused.
    const stale = await t.app.inject({ method: "POST", url: URL_, headers: as(op), payload: { files: [fixture("oval")], apply: true, base_revision_id: entry.draft.id } });
    assert.equal(stale.statusCode, 412);

    const applied = await t.app.inject({ method: "POST", url: URL_, headers: as(op), payload: { files: [fixture("oval"), fixture("round")], apply: true, base_revision_id: base } });
    assert.equal(applied.statusCode, 200, applied.body);
    assert.ok(applied.json().revision);
    const after = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.tube.catalogue", headers: { cookie: op.cookie } })).json().draft.data;
    assert.equal(after.shapes.find((s: { id: string }) => s.id === "oval").sizes["50"][0].ml, 100);
    assert.deepEqual(after.closures.find((c: { id: string }) => c.id === "airless").colours.circular["30"], ["white", "metallicSilver"]);

    // Importing the same charts again changes nothing.
    const again = await t.app.inject({ method: "POST", url: URL_, headers: as(op), payload: { files: [fixture("oval"), fixture("round")] } });
    assert.deepEqual(again.json().changes, []);

    // A catalogue from before v3 (closures without chart wordings) is upgraded, not duplicated.
    const now = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.tube.catalogue", headers: { cookie: op.cookie } })).json().draft;
    const v2 = { ...structuredClone(now.data), version: 2 };
    for (const c of v2.closures) delete c.aliases;
    v2.samples[0].shape = "eyeNozzle";
    // (Setting up the old shape touches a locked field: a super admin with a fresh second factor.)
    const admin = await signIn(t.app, t, "super_admin");
    await stepUp(t.app, admin);
    const old = await t.app.inject({ method: "PUT", url: "/v1/manage/entries/product.tube.catalogue", headers: as(admin), payload: { data: v2, base_revision_id: now.id } });
    assert.equal(old.statusCode, 200, old.body);
    const upRes = await t.app.inject({ method: "POST", url: URL_, headers: as(op), payload: { files: [fixture("round")] } });
    assert.equal(upRes.statusCode, 200, upRes.body);
    const up = upRes.json();
    assert.deepEqual(up.added, []);
    assert.ok(up.warnings[0].includes("upgraded to v3"));
    assert.ok(up.changes.some((c: { path: string; new: unknown }) => c.path === "/samples[id=printed-flip-top]/shape" && c.new === "circular"));

    // Something that is not a chart.
    const junk = await t.app.inject({ method: "POST", url: URL_, headers: as(op), payload: { files: [{ name: "notes.xlsx", data: Buffer.from("hello").toString("base64") }] } });
    assert.equal(junk.statusCode, 400);
    assert.equal(junk.json().code, "NO_CHART");

    // Viewers can look but not import.
    const viewer = await signIn(t.app, t, "viewer");
    assert.equal((await t.app.inject({ method: "POST", url: URL_, headers: as(viewer), payload: { files: [fixture("oval")] } })).statusCode, 403);
  } finally {
    await t.close();
  }
});

test("closure models: STEP converted to GLB, reviewed, mounted, approved into the catalogue draft", async () => {
  const t = await testApp({ DELIVERY_TOKEN: "test-delivery-token-0123456789abcdef", MEDIA_DIR: mkdtempSync(path.join(tmpdir(), "opex-media-")) }, { seed: true });
  try {
    const op = await signIn(t.app, t, "operator");
    const M = "/v1/manage/catalogue/tube/models";
    // A conical surface from the OpenCascade importer's own test files: a cap-like solid.
    const step = readFileSync(new URL("../../../../node_modules/occt-import-js/test/testfiles/conical-surface/conical-surface.step", import.meta.url)).toString("base64");

    assert.equal((await t.app.inject({ method: "POST", url: M, headers: as(op), payload: { closure: "nope", name: "x.step", data: step } })).statusCode, 404);
    const junk = await t.app.inject({ method: "POST", url: M, headers: as(op), payload: { closure: "conical", name: "x.step", data: Buffer.from("not cad at all").toString("base64") } });
    assert.equal(junk.statusCode, 400);
    assert.equal(junk.json().code, "CAD_REJECTED");

    const up = await t.app.inject({ method: "POST", url: M, headers: as(op), payload: { closure: "conical", name: "conical.step", data: step } });
    assert.equal(up.statusCode, 201, up.body);
    const m = up.json();
    assert.equal(m.status, "needs_review");
    assert.equal(m.source_kind, "step");
    assert.deepEqual(m.bbox.size.map(Math.round), [7, 27, 27]);
    assert.equal(m.mounting, null);
    const glb = await t.app.inject({ method: "GET", url: m.url, headers: { cookie: op.cookie } });
    assert.equal(glb.statusCode, 200);
    assert.equal(glb.rawPayload.subarray(0, 4).toString("latin1"), "glTF");

    const list = (await t.app.inject({ method: "GET", url: `${M}?closure=conical`, headers: { cookie: op.cookie } })).json();
    assert.equal(list[0].id, m.id);

    const entry = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.tube.catalogue", headers: { cookie: op.cookie } })).json();
    // Never placed by guess: approval needs the mounting.
    const early = await t.app.inject({ method: "POST", url: `${M}/${m.id}/approve`, headers: as(op), payload: { base_revision_id: entry.draft.id } });
    assert.equal(early.statusCode, 400);
    assert.equal(early.json().code, "MOUNTING_REQUIRED");

    const mounting = { axis: "+X", anchorMm: [0, 0, 0], neckDiameterMm: 13.5, thread: "M13" };
    const set = await t.app.inject({ method: "PUT", url: `${M}/${m.id}/mounting`, headers: as(op), payload: mounting });
    assert.equal(set.statusCode, 200, set.body);
    assert.deepEqual(set.json().mounting, mounting);

    assert.equal((await t.app.inject({ method: "POST", url: `${M}/${m.id}/approve`, headers: as(op), payload: { base_revision_id: null } })).statusCode, 412);
    const ok = await t.app.inject({ method: "POST", url: `${M}/${m.id}/approve`, headers: as(op), payload: { base_revision_id: entry.draft.id } });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().model.status, "approved");
    const draft = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.tube.catalogue", headers: { cookie: op.cookie } })).json().draft.data;
    const conical = draft.closures.find((c: { id: string }) => c.id === "conical");
    assert.equal(conical.model3d.axis, "+X");
    assert.match(conical.model3d.src, /^\/media\/ast_[0-9A-Z]{26}\.glb$/);
    assert.equal(conical.model, "param", "the parametric shape stays as the fallback");

    // Published, the GLB becomes public like any other media.
    const file = conical.model3d.src.slice("/media/".length);
    assert.equal((await t.app.inject({ method: "GET", url: `/media/${file}` })).statusCode, 404);
    const pub = await t.app.inject({ method: "POST", url: "/v1/manage/entries/product.tube.catalogue/publish", headers: as(op), payload: {} });
    assert.equal(pub.statusCode, 200, pub.body);
    assert.equal((await t.app.inject({ method: "GET", url: `/media/${file}` })).statusCode, 200);

    // A model made for one diameter: used only there, beside the closure's general model.
    const pair = await t.app.inject({ method: "POST", url: M, headers: as(op), payload: { closure: "conical", diameter: 30, name: "x.step", data: step } });
    assert.equal(pair.statusCode, 400);
    assert.equal(pair.json().code, "VALIDATION_FAILED");
    assert.equal((await t.app.inject({ method: "POST", url: M, headers: as(op), payload: { closure: "conical", shape: "circular", diameter: 99, name: "x.step", data: step } })).statusCode, 400);
    const at30 = await t.app.inject({ method: "POST", url: M, headers: as(op), payload: { closure: "conical", shape: "circular", diameter: 30, name: "conical-30.step", data: step } });
    assert.equal(at30.statusCode, 201, at30.body);
    const m30 = at30.json();
    assert.equal(m30.shape, "circular");
    assert.equal(m30.diameter, 30);
    assert.ok("suggested" in m30);
    assert.equal((await t.app.inject({ method: "PUT", url: `${M}/${m30.id}/mounting`, headers: as(op), payload: mounting })).statusCode, 200);
    const base = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.tube.catalogue", headers: { cookie: op.cookie } })).json().draft.id;
    const ok30 = await t.app.inject({ method: "POST", url: `${M}/${m30.id}/approve`, headers: as(op), payload: { base_revision_id: base } });
    assert.equal(ok30.statusCode, 200, ok30.body);
    const after = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.tube.catalogue", headers: { cookie: op.cookie } })).json().draft.data;
    const c2 = after.closures.find((c: { id: string }) => c.id === "conical");
    assert.equal(c2.models3d.circular["30"].modelId, m30.id);
    assert.equal(c2.model3d.modelId, m.id, "the general model stays");
    const models = (await t.app.inject({ method: "GET", url: `${M}?closure=conical`, headers: { cookie: op.cookie } })).json();
    assert.equal(models.find((x: { id: string }) => x.id === m.id).status, "approved", "a per-diameter approval archives nothing else");

    // Viewers can list but not upload.
    const viewer = await signIn(t.app, t, "viewer");
    assert.equal((await t.app.inject({ method: "POST", url: M, headers: as(viewer), payload: { closure: "conical", name: "x.step", data: step } })).statusCode, 403);
  } finally {
    await t.close();
  }
});

test("parts library: bodies and closures of any line, named, mounted, approved into product.parts", async () => {
  const t = await testApp({ DELIVERY_TOKEN: "test-delivery-token-0123456789abcdef", MEDIA_DIR: mkdtempSync(path.join(tmpdir(), "opex-media-")) }, { seed: true });
  try {
    const op = await signIn(t.app, t, "operator");
    const P = "/v1/manage/catalogue/parts";
    const step = readFileSync(new URL("../../../../node_modules/occt-import-js/test/testfiles/conical-surface/conical-surface.step", import.meta.url)).toString("base64");

    const bad = await t.app.inject({ method: "POST", url: P, headers: as(op), payload: { line: "Not A Line", kind: "body", file_name: "x.step", data: step } });
    assert.equal(bad.statusCode, 400);
    const junk = await t.app.inject({ method: "POST", url: P, headers: as(op), payload: { line: "jar", kind: "body", file_name: "x.step", data: Buffer.from("nope").toString("base64") } });
    assert.equal(junk.json().code, "CAD_REJECTED");

    const cap = await t.app.inject({ method: "POST", url: P, headers: as(op), payload: { line: "effervescent", kind: "closure", name: { fa: "درب فنری", en: "Spiral cap" }, category: "spiral", file_name: "spiral.step", data: step } });
    assert.equal(cap.statusCode, 201, cap.body);
    const c = cap.json();
    assert.equal(c.line, "effervescent");
    assert.equal(c.kind, "closure");
    assert.equal(c.closure_id, null);
    assert.equal(c.name.fa, "درب فنری");
    assert.equal(c.status, "needs_review");

    const body = await t.app.inject({ method: "POST", url: P, headers: as(op), payload: { line: "jar", kind: "body", file_name: "jar.step", data: step } });
    assert.equal(body.statusCode, 201, body.body);
    const b = body.json();
    if (b.suggested) {
      // A body's neck sits at the mouth: a face of the bounding box along its axis.
      const i = { X: 0, Y: 1, Z: 2 }[b.suggested.axis[1] as "X"];
      const face = b.suggested.axis[0] === "+" ? b.bbox.max[i] : b.bbox.min[i];
      assert.ok(Math.abs(b.suggested.anchorMm[i] - face) < 0.01);
    }

    const list = (await t.app.inject({ method: "GET", url: `${P}?line=effervescent`, headers: { cookie: op.cookie } })).json();
    assert.deepEqual(list.map((x: { id: string }) => x.id), [c.id]);
    assert.equal((await t.app.inject({ method: "GET", url: `${P}?kind=body`, headers: { cookie: op.cookie } })).json()[0].id, b.id);

    const ren = await t.app.inject({ method: "PUT", url: `${P}/${c.id}`, headers: as(op), payload: { category: "child-safe", name: { fa: "درب ایمن کودک", en: "Child-safe cap" } } });
    assert.equal(ren.statusCode, 200, ren.body);
    assert.equal(ren.json().category, "child-safe");
    const look = { finish: "gloss", hex: "#1d4a72", meshes: [{ i: 0, finish: "metal", hex: "#c9ced3" }] };
    const recol = await t.app.inject({ method: "PUT", url: `${P}/${c.id}`, headers: as(op), payload: { look } });
    assert.equal(recol.statusCode, 200, recol.body);
    assert.deepEqual(recol.json().look, look);
    assert.equal((await t.app.inject({ method: "PUT", url: `${P}/${c.id}`, headers: as(op), payload: { look: { finish: "shiny", hex: "red" } } })).statusCode, 400);

    const entry = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json();
    const base = entry.draft?.id ?? null;
    const early = await t.app.inject({ method: "POST", url: `${P}/${c.id}/approve`, headers: as(op), payload: { base_revision_id: base } });
    assert.equal(early.json().code, "MOUNTING_REQUIRED");

    const mounting = { axis: "+X", anchorMm: [0, 0, 0], neckDiameterMm: 27 };
    assert.equal((await t.app.inject({ method: "PUT", url: `${P}/${c.id}/mounting`, headers: as(op), payload: mounting })).statusCode, 200);
    assert.equal((await t.app.inject({ method: "POST", url: `${P}/${c.id}/approve`, headers: as(op), payload: { base_revision_id: "rev_stale" } })).statusCode, 412);
    const ok = await t.app.inject({ method: "POST", url: `${P}/${c.id}/approve`, headers: as(op), payload: { base_revision_id: base } });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().part.status, "approved");

    // The body, approved into a line the library did not have yet.
    assert.equal((await t.app.inject({ method: "PUT", url: `${P}/${b.id}/mounting`, headers: as(op), payload: { axis: "+Y", anchorMm: [0, 10, 0], neckDiameterMm: 27 } })).statusCode, 200);
    const ok2 = await t.app.inject({ method: "POST", url: `${P}/${b.id}/approve`, headers: as(op), payload: { base_revision_id: ok.json().revision.id } });
    assert.equal(ok2.statusCode, 200, ok2.body);
    const draft = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft.data;
    const spiral = draft.parts.find((p: { id: string }) => p.id === c.id);
    assert.equal(spiral.category, "child-safe");
    assert.equal(spiral.axis, "+X");
    assert.equal(spiral.look.finish, "gloss", "the studio's colour and finish reach the site");
    assert.match(spiral.src, /^\/media\/ast_[0-9A-Z]{26}\.glb$/);
    assert.ok(draft.lines.some((l: { id: string }) => l.id === "jar"));

    // Editing an approved part sends it back to review; approving again replaces it, never duplicates.
    assert.equal((await t.app.inject({ method: "PUT", url: `${P}/${c.id}`, headers: as(op), payload: { category: "spiral" } })).json().status, "needs_review");
    const again = await t.app.inject({ method: "POST", url: `${P}/${c.id}/approve`, headers: as(op), payload: { base_revision_id: ok2.json().revision.id } });
    assert.equal(again.statusCode, 200, again.body);
    const d2 = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft.data;
    assert.equal(d2.parts.filter((p: { id: string }) => p.id === c.id).length, 1);

    // Nozzles are built in; other types are defined by operators in product.parts → kinds.
    const noz = await t.app.inject({ method: "POST", url: P, headers: as(op), payload: { line: "tube", kind: "nozzle", name: { fa: "نازل چشم" }, file_name: "eye-nozzle.step", data: step } });
    assert.equal(noz.statusCode, 201, noz.body);
    assert.equal(noz.json().kind, "nozzle");
    const unknown = await t.app.inject({ method: "POST", url: P, headers: as(op), payload: { line: "tube", kind: "pump", file_name: "pump.step", data: step } });
    assert.equal(unknown.statusCode, 400);
    assert.equal(unknown.json().issues[0].code, "UNKNOWN_KIND");
    const pe = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json();
    const kinds = [{ id: "pump", name: { fa: "پمپ", en: "Pump" }, role: "closure" }];
    const builtin = await t.app.inject({ method: "PUT", url: `${P}/kinds`, headers: as(op), payload: { kinds: [{ id: "nozzle", name: { fa: "x" }, role: "closure" }], base_revision_id: pe.draft.id } });
    assert.equal(builtin.json().issues[0].code, "BUILTIN_KIND");
    const saveKinds = await t.app.inject({ method: "PUT", url: `${P}/kinds`, headers: as(op), payload: { kinds, base_revision_id: pe.draft.id } });
    assert.equal(saveKinds.statusCode, 200, saveKinds.body);
    assert.deepEqual(saveKinds.json().kinds, kinds);
    const pump = await t.app.inject({ method: "POST", url: P, headers: as(op), payload: { line: "tube", kind: "pump", file_name: "pump.step", data: step } });
    assert.equal(pump.statusCode, 201, pump.body);
    assert.equal((await t.app.inject({ method: "PUT", url: `${P}/${pump.json().id}/mounting`, headers: as(op), payload: { axis: "+X", anchorMm: [0, 0, 0], neckDiameterMm: 20 } })).statusCode, 200);
    const pb = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft.id;
    const okPump = await t.app.inject({ method: "POST", url: `${P}/${pump.json().id}/approve`, headers: as(op), payload: { base_revision_id: pb } });
    assert.equal(okPump.statusCode, 200, okPump.body);
    const d3 = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft.data;
    const pumpPart = d3.parts.find((x: { id: string }) => x.id === pump.json().id);
    assert.equal(pumpPart.kind, "pump");
    assert.equal(pumpPart.role, "closure");
    const drop = await t.app.inject({ method: "PUT", url: `${P}/kinds`, headers: as(op), payload: { kinds: [], base_revision_id: okPump.json().revision.id } });
    assert.equal(drop.json().issues[0].code, "KIND_IN_USE");

    // Assemblies: an approved closure seated on an approved body of the same line (or alone).
    const A = `${P}/assemblies`;
    const name = { fa: "پمپ روی بدنه" };
    const put = (assemblies: unknown[], base: string | null) => t.app.inject({ method: "PUT", url: A, headers: as(op), payload: { assemblies, base_revision_id: base } });
    const pa = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft.id;
    const codes = async (assemblies: unknown[]) => ((await put(assemblies, pa)).json().issues ?? []).map((i: { code: string }) => i.code);
    assert.deepEqual(await codes([{ id: "x", line: "tube", name, closure: "cad_nope" }]), ["UNKNOWN_PART"]);
    assert.deepEqual(await codes([{ id: "x", line: "tube", name, closure: pump.json().id, body: b.id }]), ["WRONG_LINE"]);
    assert.deepEqual(await codes([{ id: "x", line: "jar", name, closure: b.id }]), ["WRONG_ROLE"]);
    assert.deepEqual(await codes([{ id: "x", line: "tube", name, closure: pump.json().id }, { id: "x", line: "tube", name, closure: pump.json().id }]), ["DUPLICATE_ASSEMBLY"]);
    assert.equal((await put([], "rev_stale")).statusCode, 412);
    const asm = await put([{ id: "pump-alone", line: "tube", name, closure: pump.json().id }], pa);
    assert.equal(asm.statusCode, 200, asm.body);
    const d4 = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft.data;
    assert.deepEqual(d4.assemblies, [{ id: "pump-alone", line: "tube", name, closure: pump.json().id }]);
    // The tube catalogue links it, so it cannot be removed until the link goes.
    const cat = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.tube.catalogue", headers: { cookie: op.cookie } })).json();
    const link = { id: "pump-35", shape: "circular", closure: "flipTop", diameters: [35], lengths: [], assembly: "pump-alone" };
    const linked = await t.app.inject({ method: "PUT", url: "/v1/manage/entries/product.tube.catalogue", headers: as(op), payload: { data: { ...cat.draft.data, links3d: [link] }, base_revision_id: cat.draft.id } });
    assert.equal(linked.statusCode, 200, linked.body);
    assert.deepEqual(((await put([], asm.json().revision.id)).json().issues ?? []).map((i: { code: string }) => i.code), ["ASSEMBLY_IN_USE"]);

    // Shoulders (شانه) are built in: seated on a body, with their own neck for the closure.
    const upload = async (kind: string, file: string) => (await t.app.inject({ method: "POST", url: P, headers: as(op), payload: { line: "tube", kind, file_name: file, data: step } })).json();
    const tubeBody = await upload("body", "sleeve-35.step");
    const sh = await upload("shoulder", "shoulder-35.step");
    assert.equal(sh.kind, "shoulder");
    const approvePart = async (id: string) => {
      const rev = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft.id;
      return t.app.inject({ method: "POST", url: `${P}/${id}/approve`, headers: as(op), payload: { base_revision_id: rev } });
    };
    await t.app.inject({ method: "PUT", url: `${P}/${tubeBody.id}/mounting`, headers: as(op), payload: { axis: "+Y", anchorMm: [0, 80, 0], neckDiameterMm: 35 } });
    assert.equal((await approvePart(tubeBody.id)).statusCode, 200);
    await t.app.inject({ method: "PUT", url: `${P}/${sh.id}/mounting`, headers: as(op), payload: { axis: "-Y", anchorMm: [0, 0, 0], neckDiameterMm: 35 } });
    assert.equal((await approvePart(sh.id)).json().code, "MOUNTING_REQUIRED", "a shoulder needs its neck");
    const neck = { anchorMm: [0, 12, 0], neckDiameterMm: 16 };
    assert.equal((await t.app.inject({ method: "PUT", url: `${P}/${sh.id}/mounting`, headers: as(op), payload: { axis: "-Y", anchorMm: [0, 0, 0], neckDiameterMm: 35, neck } })).statusCode, 200);
    const okSh = await approvePart(sh.id);
    assert.equal(okSh.statusCode, 200, okSh.body);
    const d5 = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft;
    const shPart = d5.data.parts.find((p: { id: string }) => p.id === sh.id);
    assert.equal(shPart.role, "shoulder");
    assert.deepEqual(shPart.neck, neck);
    const keep = { id: "pump-alone", line: "tube", name, closure: pump.json().id };
    const full = { id: "pump-shoulder", line: "tube", name, body: tubeBody.id, shoulder: sh.id, closure: pump.json().id };
    const shCodes = async (assemblies: unknown[]) => ((await put(assemblies, d5.id)).json().issues ?? []).map((i: { code: string }) => i.code);
    assert.deepEqual(await shCodes([keep, { ...full, body: undefined }]), ["SHOULDER_NEEDS_BODY"]);
    assert.deepEqual(await shCodes([keep, { ...full, shoulder: tubeBody.id }]), ["WRONG_ROLE"]);
    const withSh = await put([keep, full], d5.id);
    assert.equal(withSh.statusCode, 200, withSh.body);
    assert.deepEqual(withSh.json().assemblies[1], full);

    // Delete: refused while an assembly seats the part; page blocks only show in the usage.
    const usage = async (id: string) => (await t.app.inject({ method: "GET", url: `${P}/${id}/usage`, headers: { cookie: op.cookie } })).json();
    const del = async (id: string) => {
      const rev = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft.id;
      return t.app.inject({ method: "DELETE", url: `${P}/${id}?base_revision_id=${rev}`, headers: as(op) });
    };
    assert.deepEqual((await usage(sh.id)).assemblies.map((a: { id: string }) => a.id), ["pump-shoulder"]);
    const inUse = await del(sh.id);
    assert.equal(inUse.statusCode, 409, inUse.body);
    assert.equal(inUse.json().code, "PART_IN_USE");
    assert.equal((await t.app.inject({ method: "DELETE", url: `${P}/${b.id}?base_revision_id=rev_stale`, headers: as(op) })).statusCode, 412);
    const home = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/page.home.layout", headers: { cookie: op.cookie } })).json();
    const sections = [...(home.draft.data.sections ?? []), { id: "jar-3d", type: "product3d", props: { bodyPart: b.id } }];
    // A new section on the home layout is a super admin's edit (the layout is locked for operators).
    const admin = await signIn(t.app, t, "super_admin");
    const placed = await t.app.inject({ method: "PUT", url: "/v1/manage/entries/page.home.layout", headers: as(admin), payload: { data: { ...home.draft.data, sections }, base_revision_id: home.draft.id } });
    assert.equal(placed.statusCode, 200, placed.body);
    const bUse = await usage(b.id);
    assert.deepEqual(bUse, { assemblies: [], catalogue: false, pages: [{ type: "page.home.layout", slug: "main", draft: true, published: false }] });
    const gone = await del(b.id);
    assert.equal(gone.statusCode, 200, gone.body);
    assert.equal(gone.json().part.status, "archived");
    assert.ok(gone.json().revision, "an approved part leaves the parts draft");
    const d6 = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.parts", headers: { cookie: op.cookie } })).json().draft.data;
    assert.ok(!d6.parts.some((p: { id: string }) => p.id === b.id));
    assert.ok(!(await t.app.inject({ method: "GET", url: P, headers: { cookie: op.cookie } })).json().some((p: { id: string }) => p.id === b.id), "deleted parts leave the studio's list");
    const unapproved = await del(noz.json().id);
    assert.equal(unapproved.statusCode, 200, unapproved.body);
    assert.equal(unapproved.json().revision, null, "a part never approved changes no draft");

    // Replacing the file keeps the id and links; the part goes back to review.
    const before = (await t.app.inject({ method: "GET", url: P, headers: { cookie: op.cookie } })).json().find((p: { id: string }) => p.id === tubeBody.id);
    const swap = await t.app.inject({ method: "PUT", url: `${P}/${tubeBody.id}/file`, headers: as(op), payload: { file_name: "sleeve-35-v2.step", data: step } });
    assert.equal(swap.statusCode, 200, swap.body);
    assert.equal(swap.json().id, tubeBody.id);
    assert.equal(swap.json().source_name, "sleeve-35-v2.step");
    assert.equal(swap.json().status, "needs_review");
    assert.deepEqual(swap.json().mounting, before.mounting, "the mounting stays as a starting point");
    assert.equal((await t.app.inject({ method: "PUT", url: `${P}/${tubeBody.id}/file`, headers: as(op), payload: { file_name: "x.step", data: Buffer.from("nope").toString("base64") } })).json().code, "CAD_REJECTED");

    // Tube closures keep their catalogue line and kind, and can join the parts library for assemblies.
    const tube = (await t.app.inject({ method: "POST", url: "/v1/manage/catalogue/tube/models", headers: as(op), payload: { closure: "conical", name: "conical.step", data: step } })).json();
    assert.equal((await t.app.inject({ method: "PUT", url: `${P}/${tube.id}`, headers: as(op), payload: { line: "jar" } })).json().code, "VALIDATION_FAILED");
    assert.equal((await t.app.inject({ method: "POST", url: `${P}/${tube.id}/approve`, headers: as(op), payload: { base_revision_id: asm.json().revision.id } })).json().code, "MOUNTING_REQUIRED");
    assert.equal((await t.app.inject({ method: "PUT", url: `${P}/${tube.id}/file`, headers: as(op), payload: { file_name: "x.step", data: step } })).json().issues[0].code, "TUBE_CLOSURE");
    const tubeList = (await t.app.inject({ method: "GET", url: "/v1/manage/catalogue/tube/models", headers: { cookie: op.cookie } })).json();
    assert.ok(tubeList.every((x: { closure_id: string | null }) => x.closure_id), "other lines' parts are not tube models");

    const viewer = await signIn(t.app, t, "viewer");
    assert.equal((await t.app.inject({ method: "POST", url: P, headers: as(viewer), payload: { line: "jar", kind: "body", file_name: "x.step", data: step } })).statusCode, 403);
    assert.equal((await t.app.inject({ method: "DELETE", url: `${P}/${c.id}`, headers: as(viewer) })).statusCode, 403);
  } finally {
    await t.close();
  }
});

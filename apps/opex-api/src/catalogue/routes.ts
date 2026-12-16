import type { FastifyInstance, FastifyRequest } from "fastify";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ChartCatalogue } from "@arapoush/schema";
import type { Deps } from "../app.ts";
import { audit } from "../audit/audit.ts";
import { requireOperator } from "../auth/guards.ts";
import { actorOf } from "../auth/principal.ts";
import type { Q } from "../db/index.ts";
import { badRequest, notFound, Problem } from "../http/problem.ts";
import { sha256, ulid } from "../ids.ts";
import { diff } from "../content/diff.ts";
import { getEntry, getRevision, saveDraft, typeOrThrow, validateOrThrow } from "../content/service.ts";
import { recheckOpen } from "../cr/service.ts";
import { CATALOGUE, MAX_CHART_BYTES } from "./contract.ts";
import { importCharts } from "./import.ts";
import { CadRejected, sniffCad } from "./cad.ts";
import { convertInWorker } from "./cadWorker.ts";

export const TUBE_CATALOGUE = "product.tube.catalogue";
export const PARTS = "product.parts";

type Mount = { axis: string; anchorMm: [number, number, number]; neckDiameterMm: number; thread?: string; neck?: { anchorMm: [number, number, number]; neckDiameterMm: number; thread?: string } };
type Loc = { fa?: string; en?: string; tr?: string };
type ModelRow = {
  id: string;
  closure_id: string | null;
  line: string;
  kind: string;
  name: Loc | null;
  category: string | null;
  look: unknown;
  shape_id: string | null;
  diameter: number | null;
  suggested: unknown;
  source_name: string;
  source_kind: "step" | "glb";
  status: "needs_review" | "approved" | "archived";
  asset_id: string;
  bbox: { min: number[]; max: number[]; size: number[] };
  triangles: number;
  parts: number;
  simplified: boolean;
  mounting: Mount | null;
  created_at: Date;
  approved_at: Date | null;
};
const view = (r: ModelRow) => ({
  id: r.id,
  closure_id: r.closure_id,
  shape: r.shape_id,
  diameter: r.diameter,
  source_name: r.source_name,
  source_kind: r.source_kind,
  status: r.status,
  // Unpublished assets are only readable through the operator route.
  url: `/v1/manage/media/${r.asset_id}.glb/raw`,
  bbox: r.bbox,
  triangles: r.triangles,
  parts: r.parts,
  simplified: r.simplified,
  mounting: r.mounting,
  suggested: r.suggested ?? null,
  created_at: new Date(r.created_at).toISOString(),
  approved_at: r.approved_at ? new Date(r.approved_at).toISOString() : null,
});
const partView = (r: ModelRow) => {
  const { shape: _shape, diameter: _diameter, closure_id, ...rest } = view(r);
  return { ...rest, line: r.line, kind: r.kind, name: r.name ?? null, category: r.category ?? null, look: r.look ?? null, closure_id: closure_id ?? null };
};
/** Parts library entry as the website reads it (`product.parts` → `parts`). */
type Assembly = { id: string; line: string; name: Loc; body?: string; shoulder?: string; closure: string };
type PartsDoc = { lines?: { id: string; name: Loc }[]; kinds?: { id: string; name: Loc; role: string }[]; parts?: Record<string, unknown>[]; assemblies?: Assembly[]; [k: string]: unknown };
const BUILTIN_ROLE: Record<string, string> = { body: "body", shoulder: "shoulder", closure: "closure", nozzle: "closure", insert: "insert" };
const LINE_NAMES: Record<string, Loc> = {
  tube: { fa: "تیوب چندلایه", en: "Multi-layer tube", tr: "Çok katmanlı tüp" },
  effervescent: { fa: "تیوب قرص جوشان", en: "Effervescent tube", tr: "Efervesan tüp" },
};

/**
 * A body's neck from the opening the geometry shows: the axis points out of the opening and the
 * anchor is the neck top (the mouth), where a closure's anchor meets it. The pit finder returns the
 * pit's floor for caps; for a body that is the inside of its base, so move it to the mouth.
 */
export function bodyNeck(s: { axis: string; anchorMm: number[]; neckDiameterMm: number } | null, bbox: { min: number[]; max: number[] }) {
  if (!s) return s;
  const i = { X: 0, Y: 1, Z: 2 }[s.axis[1] as "X" | "Y" | "Z"];
  const a = [...s.anchorMm] as [number, number, number];
  // A cap's axis points from its ceiling towards its opening; a body's mouth is at the far end too.
  a[i] = s.axis[0] === "+" ? bbox.max[i]! : bbox.min[i]!;
  return { ...s, anchorMm: a.map((v) => Math.round(v * 100) / 100) as [number, number, number] };
}

/**
 * Tube catalogue tools (T1). The size-chart import previews against the current draft and, when
 * applied, saves a normal draft revision: review, change requests and publishing work as for any
 * other edit.
 */
export async function catalogueModule(app: FastifyInstance, deps: Deps) {
  const { db, config } = deps;
  const tenant = config.TENANT;
  const write = requireOperator(deps, "operator");
  const read = requireOperator(deps, "viewer");

  const draftOf = async (q: Q, lock = false) => {
    const e = await getEntry(q, tenant, TUBE_CATALOGUE, "main", lock);
    const data = (e.draft_revision_id ? (await getRevision(q, e.draft_revision_id)).data : {}) as ChartCatalogue;
    return { e, data };
  };
  const modelOrThrow = async (q: Q, id: string) => {
    const [m] = await q<ModelRow>(`SELECT * FROM cad_models WHERE id = $1 AND tenant_id = $2`, [id, tenant]);
    if (!m) throw notFound("Model");
    return m;
  };

  /** Converts and stores one factory file; shared by tube closures and the parts library. */
  const convertAndStore = async (req: FastifyRequest, bytes: Uint8Array, o: { name: string; unit: "mm" | "m"; resource: Record<string, unknown> }) => {
    const reject = async (reason: string) => {
      await db.tx((q) => audit(q, tenant, { action: "cad.rejected", result: "failure", actor: actorOf(req), request: req.info, resource: { ...o.resource, name: o.name.slice(0, 200), bytes: bytes.length }, reason }));
      return badRequest("CAD_REJECTED", reason);
    };
    const kind = sniffCad(bytes);
    if (!kind) throw await reject("Not a STEP (.step/.stp) or GLB file");
    let r;
    try {
      r = await convertInWorker(bytes, { unit: o.unit });
    } catch (e) {
      throw await reject(e instanceof CadRejected ? e.message : "The file could not be converted");
    }
    const glbHash = sha256(Buffer.from(r.glb));
    const [same] = await db.q<{ id: string }>(`SELECT id FROM assets WHERE tenant_id = $1 AND sha256 = $2`, [tenant, glbHash]);
    const assetId = same?.id ?? ulid("ast_");
    if (!same) {
      mkdirSync(config.MEDIA_DIR, { recursive: true });
      writeFileSync(path.join(config.MEDIA_DIR, `${assetId}.glb`), r.glb, { mode: 0o640 });
    }
    /** The asset row; call inside the transaction that records the model. */
    const record = async (q: Q) => {
      if (!same)
        await q(`INSERT INTO assets (id, tenant_id, sha256, mime, bytes, original_name, status, scan, uploaded_by) VALUES ($1,$2,$3,'model/gltf-binary',$4,$5,'clean','converted',$6)`, [assetId, tenant, glbHash, r.glb.length, o.name.slice(0, 200), actorOf(req).id]);
    };
    return { kind, r, assetId, record, sourceHash: sha256(Buffer.from(bytes)) };
  };

  // Factory CAD → web model (T2). Conversion runs in a worker; the result waits for review.
  app.post("/v1/manage/catalogue/tube/models", { preHandler: write, bodyLimit: 40 * 1024 * 1024, config: { rateLimit: { max: 20, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const body = CATALOGUE.uploadModel.body.parse(req.body);
    const { data } = await draftOf(db.q);
    if (!data.closures?.some((c) => c.id === body.closure)) throw notFound("Closure");
    if ((body.shape === undefined) !== (body.diameter === undefined)) throw badRequest("VALIDATION_FAILED", "Give both shape and diameter, or neither", { issues: [{ path: "/diameter", code: "PAIR", message: "shape and diameter go together" }] });
    if (body.shape !== undefined && !data.shapes?.find((s) => s.id === body.shape)?.sizes?.[String(body.diameter)])
      throw badRequest("VALIDATION_FAILED", "That shape does not offer this diameter", { issues: [{ path: "/diameter", code: "UNKNOWN", message: `${body.shape} has no Ø${body.diameter}` }] });
    const bytes = new Uint8Array(Buffer.from(body.data, "base64"));
    // The same file uploaded again (another diameter, a duplicate) shares the stored GLB.
    const { kind, r, assetId, record, sourceHash } = await convertAndStore(req, bytes, { name: body.name, unit: body.unit, resource: { closure: body.closure } });
    const id = ulid("cad_");
    const actor = actorOf(req);
    const row = await db.tx(async (q) => {
      await record(q);
      const [m] = await q<ModelRow>(
        `INSERT INTO cad_models (id, tenant_id, closure_id, shape_id, diameter, source_name, source_kind, source_sha256, asset_id, bbox, triangles, parts, simplified, suggested, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
        [id, tenant, body.closure, body.shape ?? null, body.diameter ?? null, body.name.slice(0, 200), kind, sourceHash, assetId, JSON.stringify(r.bbox), r.triangles, r.parts, r.simplified, r.suggested ? JSON.stringify(r.suggested) : null, actor.id],
      );
      await audit(q, tenant, { action: "cad.uploaded", actor, request: req.info, resource: { type: "cad_model", id, closure: body.closure, shape: body.shape, diameter: body.diameter, kind, bytes: bytes.length, glb_bytes: r.glb.length, triangles: r.triangles, suggested: r.suggested?.confidence ?? null } });
      return m!;
    });
    return reply.code(201).send(view(row));
  });

  app.get("/v1/manage/catalogue/tube/models", { preHandler: read }, async (req) => {
    const { closure } = CATALOGUE.listModels.query.parse(req.query);
    const rows = await db.q<ModelRow>(`SELECT * FROM cad_models WHERE tenant_id = $1 AND closure_id IS NOT NULL AND ($2::text IS NULL OR closure_id = $2) ORDER BY created_at DESC LIMIT 200`, [tenant, closure ?? null]);
    return rows.map(view);
  });

  app.put("/v1/manage/catalogue/tube/models/:id/mounting", { preHandler: write }, async (req) => {
    const { id } = CATALOGUE.mountModel.params.parse(req.params);
    const mounting = CATALOGUE.mountModel.body.parse(req.body);
    return db.tx(async (q) => {
      const m = await modelOrThrow(q, id);
      const [u] = await q<ModelRow>(`UPDATE cad_models SET mounting = $2, status = CASE WHEN status = 'approved' THEN 'needs_review' ELSE status END, updated_at = clock_timestamp() WHERE id = $1 RETURNING *`, [m.id, JSON.stringify(mounting)]);
      await audit(q, tenant, { action: "cad.mounting", actor: actorOf(req), request: req.info, resource: { type: "cad_model", id, closure: m.closure_id, mounting } });
      return view(u!);
    });
  });

  app.post("/v1/manage/catalogue/tube/models/:id/approve", { preHandler: write }, async (req) => {
    const { id } = CATALOGUE.approveModel.params.parse(req.params);
    const body = CATALOGUE.approveModel.body.parse(req.body);
    return db.tx(async (q) => {
      const m = await modelOrThrow(q, id);
      if (!m.mounting) throw badRequest("MOUNTING_REQUIRED", "Set the mounting first: axis, anchor point and neck diameter");
      const { e, data } = await draftOf(q, true);
      if ((body.base_revision_id ?? null) !== e.draft_revision_id) throw new Problem(412, "CONFLICT_BASE_REVISION", "The catalogue changed; reload", { current: e.draft_revision_id });
      const next = structuredClone(data);
      const closure = next.closures.find((c) => c.id === m.closure_id);
      if (!closure) throw notFound("Closure");
      const model3d = { src: `/media/${m.asset_id}.glb`, modelId: m.id, axis: m.mounting.axis, anchorMm: m.mounting.anchorMm, neckDiameterMm: m.mounting.neckDiameterMm, sizeMm: m.bbox.size };
      if (m.shape_id && m.diameter != null) {
        const by = (closure.models3d ??= {}) as Record<string, Record<string, typeof model3d>>;
        (by[m.shape_id] ??= {})[String(m.diameter)] = model3d;
      } else closure.model3d = model3d;
      const where = m.shape_id ? ` at ${m.shape_id} Ø${m.diameter}` : "";
      const saved = await saveDraft(q, tenant, { typeKey: TUBE_CATALOGUE, data: next, baseRevisionId: e.draft_revision_id, actor: actorOf(req), request: req.info, note: `3D model for ${m.closure_id}${where}: ${m.source_name}` });
      await q(
        `UPDATE cad_models SET status = 'archived', updated_at = clock_timestamp() WHERE tenant_id = $1 AND closure_id = $2 AND shape_id IS NOT DISTINCT FROM $4 AND diameter IS NOT DISTINCT FROM $5 AND status = 'approved' AND id <> $3`,
        [tenant, m.closure_id, m.id, m.shape_id, m.diameter],
      );
      const [u] = await q<ModelRow>(`UPDATE cad_models SET status = 'approved', approved_by = $2, approved_at = clock_timestamp(), updated_at = clock_timestamp() WHERE id = $1 RETURNING *`, [m.id, actorOf(req).id]);
      await audit(q, tenant, { action: "cad.approved", actor: actorOf(req), request: req.info, resource: { type: "cad_model", id, closure: m.closure_id, revision: saved.revision.id } });
      return { model: view(u!), revision: { id: saved.revision.id, number: saved.revision.number } };
    });
  });

  // ---- Parts library (S2): bodies, closures and inserts of every product line ----
  const partsDraft = async (q: Q, lock = false) => {
    const e = await getEntry(q, tenant, PARTS, "main", lock);
    const data = (e.draft_revision_id ? (await getRevision(q, e.draft_revision_id)).data : {}) as PartsDoc;
    return { e, data };
  };
  /** A type's role: built in, or defined by operators in product.parts → kinds. Unknown types are refused. */
  const roleOf = async (q: Q, kind: string) => {
    if (BUILTIN_ROLE[kind]) return BUILTIN_ROLE[kind];
    const role = (await partsDraft(q)).data.kinds?.find((k) => k.id === kind)?.role;
    if (!role) throw badRequest("VALIDATION_FAILED", "Unknown part type", { issues: [{ path: "/kind", code: "UNKNOWN_KIND", message: `Define "${kind}" in the 3D studio's part types first` }] });
    return role;
  };

  app.post("/v1/manage/catalogue/parts", { preHandler: write, bodyLimit: 40 * 1024 * 1024, config: { rateLimit: { max: 20, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const body = CATALOGUE.uploadPart.body.parse(req.body);
    const role = await roleOf(db.q, body.kind);
    const bytes = new Uint8Array(Buffer.from(body.data, "base64"));
    const { kind, r, assetId, record, sourceHash } = await convertAndStore(req, bytes, { name: body.file_name, unit: body.unit, resource: { line: body.line, kind: body.kind } });
    // A body's neck is its mouth: the pit finder sees the inside of the base, so move it to the opening.
    const suggested = role === "body" && r.suggested ? { ...r.suggested, ...bodyNeck(r.suggested, r.bbox) } : r.suggested;
    const id = ulid("cad_");
    const actor = actorOf(req);
    const row = await db.tx(async (q) => {
      await record(q);
      const [m] = await q<ModelRow>(
        `INSERT INTO cad_models (id, tenant_id, closure_id, line, kind, name, category, source_name, source_kind, source_sha256, asset_id, bbox, triangles, parts, simplified, suggested, created_by) VALUES ($1,$2,NULL,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
        [id, tenant, body.line, body.kind, body.name ? JSON.stringify(body.name) : null, body.category ?? null, body.file_name.slice(0, 200), kind, sourceHash, assetId, JSON.stringify(r.bbox), r.triangles, r.parts, r.simplified, suggested ? JSON.stringify(suggested) : null, actor.id],
      );
      await audit(q, tenant, { action: "cad.uploaded", actor, request: req.info, resource: { type: "cad_model", id, line: body.line, kind: body.kind, source: kind, bytes: bytes.length, glb_bytes: r.glb.length, triangles: r.triangles } });
      return m!;
    });
    return reply.code(201).send(partView(row));
  });

  app.get("/v1/manage/catalogue/parts", { preHandler: read }, async (req) => {
    const { line, kind } = CATALOGUE.listParts.query.parse(req.query);
    const rows = await db.q<ModelRow>(`SELECT * FROM cad_models WHERE tenant_id = $1 AND status <> 'archived' AND ($2::text IS NULL OR line = $2) AND ($3::text IS NULL OR kind = $3) ORDER BY created_at DESC LIMIT 300`, [tenant, line ?? null, kind ?? null]);
    return rows.map(partView);
  });

  app.put("/v1/manage/catalogue/parts/:id", { preHandler: write }, async (req) => {
    const { id } = CATALOGUE.updatePart.params.parse(req.params);
    const body = CATALOGUE.updatePart.body.parse(req.body);
    return db.tx(async (q) => {
      const m = await modelOrThrow(q, id);
      if (body.kind) await roleOf(q, body.kind);
      if (m.closure_id && ((body.line && body.line !== "tube") || (body.kind && body.kind !== "closure")))
        throw badRequest("VALIDATION_FAILED", "A tube closure stays a tube closure", { issues: [{ path: body.line ? "/line" : "/kind", code: "TUBE_CLOSURE", message: "Upload it again as a part of the other line" }] });
      const [u] = await q<ModelRow>(
        `UPDATE cad_models SET line = COALESCE($2, line), kind = COALESCE($3, kind), name = COALESCE($4, name), category = CASE WHEN $5 THEN $6 ELSE category END, look = CASE WHEN $7 THEN $8::jsonb ELSE look END,
           status = CASE WHEN status = 'approved' AND closure_id IS NULL THEN 'needs_review' ELSE status END, updated_at = clock_timestamp() WHERE id = $1 RETURNING *`,
        [m.id, body.line ?? null, body.kind ?? null, body.name ? JSON.stringify(body.name) : null, body.category !== undefined, body.category ?? null, body.look !== undefined, body.look ? JSON.stringify(body.look) : null],
      );
      await audit(q, tenant, { action: "cad.updated", actor: actorOf(req), request: req.info, resource: { type: "cad_model", id, line: u!.line, kind: u!.kind, changed: Object.keys(body) } });
      return partView(u!);
    });
  });

  /** Where a part is used: assemblies and the tube catalogue (drafts) block a delete; page blocks only warn. */
  const partUsage = async (q: Q, id: string) => {
    const { data } = await partsDraft(q);
    const assemblies = (data.assemblies ?? []).filter((a) => a.body === id || a.shoulder === id || a.closure === id).map((a) => ({ id: a.id, name: a.name }));
    const needle = JSON.stringify(id);
    const rows = await q<{ type_key: string; slug: string; draft: boolean | null; published: boolean | null }>(
      `SELECT e.type_key, e.slug, strpos(d.data::text, $2) > 0 AS draft, strpos(p.data::text, $2) > 0 AS published
         FROM entries e LEFT JOIN revisions d ON d.id = e.draft_revision_id LEFT JOIN revisions p ON p.id = e.published_revision_id
        WHERE e.tenant_id = $1 AND e.type_key <> $3 AND (strpos(d.data::text, $2) > 0 OR strpos(p.data::text, $2) > 0)
        ORDER BY e.type_key, e.slug`,
      [tenant, needle, PARTS],
    );
    const catalogue = rows.some((r) => r.type_key === TUBE_CATALOGUE && r.draft);
    const pages = rows.filter((r) => r.type_key !== TUBE_CATALOGUE).map((r) => ({ type: r.type_key, slug: r.slug, draft: !!r.draft, published: !!r.published }));
    return { assemblies, catalogue, pages };
  };

  app.get("/v1/manage/catalogue/parts/:id/usage", { preHandler: read }, async (req) => {
    const { id } = CATALOGUE.partUsage.params.parse(req.params);
    const m = await modelOrThrow(db.q, id);
    return partUsage(db.q, m.id);
  });

  app.delete("/v1/manage/catalogue/parts/:id", { preHandler: write }, async (req) => {
    const { id } = CATALOGUE.deletePart.params.parse(req.params);
    const { base_revision_id } = CATALOGUE.deletePart.query.parse(req.query);
    return db.tx(async (q) => {
      const m = await modelOrThrow(q, id);
      const { e, data } = await partsDraft(q, true);
      if ((base_revision_id ?? null) !== e.draft_revision_id) throw new Problem(412, "CONFLICT_BASE_REVISION", "The parts library changed; reload", { current: e.draft_revision_id });
      const uses = await partUsage(q, m.id);
      if (uses.assemblies.length || uses.catalogue)
        throw new Problem(409, "PART_IN_USE", uses.assemblies.length ? `Assemblies use this part: ${uses.assemblies.map((a) => a.id).join(", ")}; change or delete them first` : "The tube catalogue places this model on a closure; remove it there first", { uses });
      let revision: { id: string; number: number } | null = null;
      if ((data.parts ?? []).some((p) => p.id === m.id)) {
        const next = { ...structuredClone(data), parts: (data.parts ?? []).filter((p) => p.id !== m.id) };
        const saved = await saveDraft(q, tenant, { typeKey: PARTS, data: next, baseRevisionId: e.draft_revision_id, actor: actorOf(req), request: req.info, note: `Deleted 3D ${m.kind} for ${m.line}: ${m.source_name}` });
        revision = { id: saved.revision.id, number: saved.revision.number };
      }
      const [u] = await q<ModelRow>(`UPDATE cad_models SET status = 'archived', updated_at = clock_timestamp() WHERE id = $1 RETURNING *`, [m.id]);
      await audit(q, tenant, { action: "cad.deleted", actor: actorOf(req), request: req.info, resource: { type: "cad_model", id, line: m.line, kind: m.kind, revision: revision?.id ?? null, pages: uses.pages.map((p) => `${p.type}/${p.slug}`) } });
      return { part: partView(u!), revision };
    });
  });

  app.put("/v1/manage/catalogue/parts/:id/file", { preHandler: write, bodyLimit: 40 * 1024 * 1024, config: { rateLimit: { max: 20, timeWindow: "10 minutes" } } }, async (req) => {
    const { id } = CATALOGUE.replacePartFile.params.parse(req.params);
    const body = CATALOGUE.replacePartFile.body.parse(req.body);
    const m = await modelOrThrow(db.q, id);
    if (m.closure_id) throw badRequest("VALIDATION_FAILED", "A tube closure's file is replaced in the tube catalogue", { issues: [{ path: "/data", code: "TUBE_CLOSURE", message: "Upload the new file in the tube catalogue's closure models" }] });
    const role = await roleOf(db.q, m.kind);
    const bytes = new Uint8Array(Buffer.from(body.data, "base64"));
    const { kind, r, assetId, record, sourceHash } = await convertAndStore(req, bytes, { name: body.file_name, unit: body.unit, resource: { id, line: m.line, kind: m.kind } });
    const suggested = role === "body" && r.suggested ? { ...r.suggested, ...bodyNeck(r.suggested, r.bbox) } : r.suggested;
    const actor = actorOf(req);
    const row = await db.tx(async (q) => {
      await record(q);
      const [u] = await q<ModelRow>(
        `UPDATE cad_models SET source_name = $2, source_kind = $3, source_sha256 = $4, asset_id = $5, bbox = $6, triangles = $7, parts = $8, simplified = $9, suggested = $10,
           status = CASE WHEN status = 'archived' THEN status ELSE 'needs_review' END, updated_at = clock_timestamp() WHERE id = $1 RETURNING *`,
        [m.id, body.file_name.slice(0, 200), kind, sourceHash, assetId, JSON.stringify(r.bbox), r.triangles, r.parts, r.simplified, suggested ? JSON.stringify(suggested) : null],
      );
      await audit(q, tenant, { action: "cad.replaced", actor, request: req.info, resource: { type: "cad_model", id, line: m.line, kind: m.kind, source: kind, bytes: bytes.length, glb_bytes: r.glb.length, triangles: r.triangles, previous: m.source_name } });
      return u!;
    });
    return partView(row);
  });

  app.put("/v1/manage/catalogue/parts/:id/mounting", { preHandler: write }, async (req) => {
    const { id } = CATALOGUE.mountPart.params.parse(req.params);
    const mounting = CATALOGUE.mountPart.body.parse(req.body);
    return db.tx(async (q) => {
      const m = await modelOrThrow(q, id);
      const [u] = await q<ModelRow>(`UPDATE cad_models SET mounting = $2, status = CASE WHEN status = 'approved' THEN 'needs_review' ELSE status END, updated_at = clock_timestamp() WHERE id = $1 RETURNING *`, [m.id, JSON.stringify(mounting)]);
      await audit(q, tenant, { action: "cad.mounting", actor: actorOf(req), request: req.info, resource: { type: "cad_model", id, line: m.line, kind: m.kind, mounting } });
      return partView(u!);
    });
  });

  app.put("/v1/manage/catalogue/parts/kinds", { preHandler: write }, async (req) => {
    const body = CATALOGUE.setPartKinds.body.parse(req.body);
    return db.tx(async (q) => {
      const { e, data } = await partsDraft(q, true);
      if ((body.base_revision_id ?? null) !== e.draft_revision_id) throw new Problem(412, "CONFLICT_BASE_REVISION", "The parts library changed; reload", { current: e.draft_revision_id });
      const issues: { path: string; code: string; message: string }[] = [];
      const seen = new Set<string>();
      body.kinds.forEach((k, i) => {
        if (BUILTIN_ROLE[k.id]) issues.push({ path: `/kinds/${i}/id`, code: "BUILTIN_KIND", message: `"${k.id}" is built in` });
        else if (seen.has(k.id)) issues.push({ path: `/kinds/${i}/id`, code: "DUPLICATE_KIND", message: `"${k.id}" appears twice` });
        seen.add(k.id);
      });
      // An old custom type whose id is now built in (`shoulder`) drops out; its parts follow the built-in type.
      const removed = (data.kinds ?? []).map((k) => k.id).filter((id) => !seen.has(id) && !BUILTIN_ROLE[id]);
      if (removed.length) {
        const used = await q<{ kind: string }>(`SELECT DISTINCT kind FROM cad_models WHERE tenant_id = $1 AND status <> 'archived' AND kind = ANY($2)`, [tenant, removed]);
        for (const u of used) issues.push({ path: "/kinds", code: "KIND_IN_USE", message: `Parts of type "${u.kind}" exist; change or archive them first` });
      }
      if (issues.length) throw badRequest("VALIDATION_FAILED", "The part types are not valid", { issues });
      const kinds = body.kinds.map((k) => ({ id: k.id, name: k.name, role: k.role }));
      const saved = await saveDraft(q, tenant, { typeKey: PARTS, data: { ...structuredClone(data), kinds }, baseRevisionId: e.draft_revision_id, actor: actorOf(req), request: req.info, note: `Part types: ${kinds.map((k) => k.id).join(", ") || "none"}` });
      await audit(q, tenant, { action: "cad.kinds", actor: actorOf(req), request: req.info, resource: { type: "content_entry", id: PARTS, kinds: kinds.map((k) => k.id), revision: saved.revision.id } });
      return { kinds, revision: { id: saved.revision.id, number: saved.revision.number } };
    });
  });

  app.put("/v1/manage/catalogue/parts/assemblies", { preHandler: write }, async (req) => {
    const body = CATALOGUE.setAssemblies.body.parse(req.body);
    return db.tx(async (q) => {
      const { e, data } = await partsDraft(q, true);
      if ((body.base_revision_id ?? null) !== e.draft_revision_id) throw new Problem(412, "CONFLICT_BASE_REVISION", "The parts library changed; reload", { current: e.draft_revision_id });
      const issues: { path: string; code: string; message: string }[] = [];
      const approved = new Map((data.parts ?? []).map((p) => [String(p.id), p as { id: string; line: string; kind: string; role?: string }]));
      const roleOfPart = (p: { kind: string; role?: string }) => p.role ?? BUILTIN_ROLE[p.kind] ?? data.kinds?.find((k) => k.id === p.kind)?.role ?? "closure";
      const seen = new Set<string>();
      body.assemblies.forEach((a, i) => {
        if (seen.has(a.id)) issues.push({ path: `/assemblies/${i}/id`, code: "DUPLICATE_ASSEMBLY", message: `"${a.id}" appears twice` });
        seen.add(a.id);
        if (a.shoulder && !a.body) issues.push({ path: `/assemblies/${i}/shoulder`, code: "SHOULDER_NEEDS_BODY", message: "A shoulder sits on a body; choose the body too" });
        for (const [slot, want] of [["closure", "closure"], ["shoulder", "shoulder"], ["body", "body"]] as const) {
          const id = a[slot];
          if (!id) continue;
          const p = approved.get(id);
          if (!p) issues.push({ path: `/assemblies/${i}/${slot}`, code: "UNKNOWN_PART", message: `"${id}" is not an approved part; approve it in the studio first` });
          else if (roleOfPart(p) !== want) issues.push({ path: `/assemblies/${i}/${slot}`, code: "WRONG_ROLE", message: `"${id}" is not placed as a ${want}` });
          else if (p.line !== a.line) issues.push({ path: `/assemblies/${i}/${slot}`, code: "WRONG_LINE", message: `"${id}" belongs to line ${p.line}` });
        }
      });
      // The tube catalogue links assemblies by id: one still linked (draft or published) stays.
      const removed = (data.assemblies ?? []).map((a) => a.id).filter((id) => !seen.has(id));
      if (removed.length) {
        const tube = await getEntry(q, tenant, TUBE_CATALOGUE, "main");
        const revs = [...new Set([tube.draft_revision_id, tube.published_revision_id].filter((x): x is string => !!x))];
        const linked = new Set<string>();
        for (const r of revs) for (const l of ((await getRevision(q, r)).data as { links3d?: { assembly?: string }[] }).links3d ?? []) if (l.assembly) linked.add(l.assembly);
        for (const id of removed) if (linked.has(id)) issues.push({ path: "/assemblies", code: "ASSEMBLY_IN_USE", message: `The tube catalogue links "${id}"; remove the link first` });
      }
      if (issues.length) throw badRequest("VALIDATION_FAILED", "The assemblies are not valid", { issues });
      const assemblies = body.assemblies.map((a) => ({ id: a.id, line: a.line, name: a.name, ...(a.body ? { body: a.body } : {}), ...(a.shoulder ? { shoulder: a.shoulder } : {}), closure: a.closure }));
      const saved = await saveDraft(q, tenant, { typeKey: PARTS, data: { ...structuredClone(data), assemblies }, baseRevisionId: e.draft_revision_id, actor: actorOf(req), request: req.info, note: `Assemblies: ${assemblies.map((a) => a.id).join(", ") || "none"}` });
      await audit(q, tenant, { action: "cad.assemblies", actor: actorOf(req), request: req.info, resource: { type: "content_entry", id: PARTS, assemblies: assemblies.map((a) => a.id), revision: saved.revision.id } });
      return { assemblies, revision: { id: saved.revision.id, number: saved.revision.number } };
    });
  });

  app.post("/v1/manage/catalogue/parts/:id/approve", { preHandler: write }, async (req) => {
    const { id } = CATALOGUE.approvePart.params.parse(req.params);
    const body = CATALOGUE.approvePart.body.parse(req.body);
    return db.tx(async (q) => {
      const m = await modelOrThrow(q, id);
      if (!m.mounting) throw badRequest("MOUNTING_REQUIRED", "Set the mounting first: axis, anchor point and neck diameter");
      const role = await roleOf(q, m.kind);
      if (role === "shoulder" && !m.mounting.neck) throw badRequest("MOUNTING_REQUIRED", "Set the shoulder's neck first: where the closure seats and its diameter");
      const { e, data } = await partsDraft(q, true);
      if ((body.base_revision_id ?? null) !== e.draft_revision_id) throw new Problem(412, "CONFLICT_BASE_REVISION", "The parts library changed; reload", { current: e.draft_revision_id });
      const next = structuredClone(data);
      const part = {
        id: m.id,
        line: m.line,
        kind: m.kind,
        role,
        ...(m.category ? { category: m.category } : {}),
        name: m.name ?? { fa: m.source_name, en: m.source_name, tr: m.source_name },
        src: `/media/${m.asset_id}.glb`,
        axis: m.mounting.axis,
        anchorMm: m.mounting.anchorMm,
        neckDiameterMm: m.mounting.neckDiameterMm,
        ...(role === "shoulder" && m.mounting.neck ? { neck: { anchorMm: m.mounting.neck.anchorMm, neckDiameterMm: m.mounting.neck.neckDiameterMm } } : {}),
        sizeMm: m.bbox.size,
        ...(m.look ? { look: m.look } : {}),
      };
      next.parts = [...(next.parts ?? []).filter((p) => p.id !== m.id), part];
      if (!(next.lines ?? []).some((l) => l.id === m.line)) next.lines = [...(next.lines ?? []), { id: m.line, name: LINE_NAMES[m.line] ?? { fa: m.line, en: m.line, tr: m.line } }];
      const saved = await saveDraft(q, tenant, { typeKey: PARTS, data: next, baseRevisionId: e.draft_revision_id, actor: actorOf(req), request: req.info, note: `3D ${m.kind} for ${m.line}: ${m.source_name}` });
      const [u] = await q<ModelRow>(`UPDATE cad_models SET status = 'approved', approved_by = $2, approved_at = clock_timestamp(), updated_at = clock_timestamp() WHERE id = $1 RETURNING *`, [m.id, actorOf(req).id]);
      await audit(q, tenant, { action: "cad.approved", actor: actorOf(req), request: req.info, resource: { type: "cad_model", id, line: m.line, kind: m.kind, revision: saved.revision.id } });
      return { part: partView(u!), revision: { id: saved.revision.id, number: saved.revision.number } };
    });
  });

  app.post("/v1/manage/catalogue/tube/import", { preHandler: write, bodyLimit: 20 * 1024 * 1024, config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req) => {
    const body = CATALOGUE.importCharts.body.parse(req.body);
    const files = body.files.map((f) => {
      const bytes = Buffer.from(f.data, "base64");
      if (bytes.length > MAX_CHART_BYTES) throw badRequest("VALIDATION_FAILED", "File too large", { issues: [{ path: `/files/${f.name}`, code: "TOO_LARGE", message: "2 MB at most" }] });
      return { name: f.name, bytes: new Uint8Array(bytes) };
    });
    const t = typeOrThrow(TUBE_CATALOGUE);

    return db.tx(async (q) => {
      const e = await getEntry(q, tenant, TUBE_CATALOGUE, "main", body.apply);
      const current = e.draft_revision_id ? (await getRevision(q, e.draft_revision_id)).data : {};
      if (body.apply && (body.base_revision_id ?? null) !== e.draft_revision_id) throw new Problem(412, "CONFLICT_BASE_REVISION", "The catalogue changed since the preview; preview again", { current: e.draft_revision_id });

      const r = importCharts(current as ChartCatalogue, files, { keepMissing: body.keep_missing });
      if (!r.charts.some((c) => c.shape)) throw badRequest("NO_CHART", "No file could be read as a size chart", { warnings: r.warnings.slice(0, 50) });
      const next = { ...r.catalogue, updated: new Date().toISOString().slice(0, 10) };
      validateOrThrow(t, next);
      const changes = diff(current, next).filter((c) => c.path !== "/updated");
      const summary = { charts: r.charts, warnings: r.warnings, added: r.added, changes: changes.slice(0, 2000), base_revision_id: e.draft_revision_id };
      if (!body.apply || !changes.length) return { ...summary, revision: null };

      const saved = await saveDraft(q, tenant, { typeKey: TUBE_CATALOGUE, data: next, baseRevisionId: e.draft_revision_id, actor: actorOf(req), request: req.info, note: body.note ?? `Size charts: ${r.charts.map((c) => c.file).join(", ")}` });
      await recheckOpen(q, tenant, TUBE_CATALOGUE, { actor: actorOf(req), request: req.info });
      return { ...summary, revision: { id: saved.revision.id, number: saved.revision.number } };
    });
  });
}

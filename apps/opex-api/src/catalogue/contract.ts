import { z } from "zod";
import { route } from "../openapi/contract.ts";

const S = "catalogue/routes.ts";
const tags = ["Catalogue"];

export const MAX_CHART_BYTES = 2 * 1024 * 1024;

export const ImportBody = z.strictObject({
  files: z
    .array(
      z.strictObject({
        name: z.string().min(1).max(200).describe("File name, for the report."),
        data: z
          .string()
          .max(Math.ceil((MAX_CHART_BYTES * 4) / 3) + 4)
          .describe("The .xlsx file, base64 (2 MB at most)."),
      }),
    )
    .min(1)
    .max(6),
  keep_missing: z.boolean().default(true).describe("Keep diameters and closures a chart does not mention (charts are often partial)."),
  apply: z.boolean().default(false).describe("false: preview only. true: save the result as a new draft."),
  base_revision_id: z.string().max(40).nullable().optional().describe("The draft you previewed against; required with apply."),
  note: z.string().max(500).optional(),
});

export const Axis = z.enum(["+Y", "-Y", "+X", "-X", "+Z", "-Z"]).describe("Direction from the cap's mounting face towards the tube (the opening), in the model's own axes.");
export const Mounting = z
  .strictObject({
    axis: Axis,
    anchorMm: z.tuple([z.number(), z.number(), z.number()]).describe("Point on the mounting face that sits on the top of the tube neck, in model millimetres."),
    neckDiameterMm: z.number().positive().max(120).describe("Neck (thread) diameter the cap is made for."),
    thread: z.string().max(60).optional().describe("Thread designation, if any (e.g. 24/410)."),
    neck: z
      .strictObject({
        anchorMm: z.tuple([z.number(), z.number(), z.number()]).describe("The shoulder's neck top, where a closure's anchor meets it, in model millimetres."),
        neckDiameterMm: z.number().positive().max(120).describe("Neck (thread) diameter of the shoulder."),
        thread: z.string().max(60).optional(),
      })
      .optional()
      .describe("Shoulders only: the neck on top, where closures seat. It faces away from `axis`. A shoulder is approved only with it."),
  })
  .meta({ id: "Mounting" });
export const Suggested = z
  .object({
    axis: Axis,
    anchorMm: z.tuple([z.number(), z.number(), z.number()]),
    neckDiameterMm: z.number(),
    confidence: z.enum(["high", "low"]).describe("high: one side is clearly an open, walled, round pit. low: check it in the preview."),
    score: z.tuple([z.number(), z.number()]).describe("Pit strength of the best side and of the runner-up."),
  })
  .meta({ id: "SuggestedMounting" });
export const CadModel = z
  .object({
    id: z.string(),
    closure_id: z.string(),
    shape: z.string().nullable().describe("Catalogue shape the model is for; null: every shape."),
    diameter: z.number().nullable().describe("Tube diameter (mm) the model is for; null: every diameter."),
    source_name: z.string(),
    source_kind: z.enum(["step", "glb"]),
    status: z.enum(["needs_review", "approved", "archived"]),
    url: z.string().describe("The converted GLB (console preview path until published)."),
    bbox: z.object({ min: z.array(z.number()), max: z.array(z.number()), size: z.array(z.number()) }).describe("Millimetres."),
    triangles: z.number(),
    parts: z.number(),
    simplified: z.boolean(),
    mounting: Mounting.nullable(),
    suggested: Suggested.nullable().describe("Mounting read off the geometry: where the opening is, the ceiling the neck top meets and the neck width. A suggestion; set the mounting to use it."),
    created_at: z.string(),
    approved_at: z.string().nullable(),
  })
  .meta({ id: "CadModel" });
export const FINISHES = ["matte", "gloss", "metal", "brushed", "clear", "glass"] as const;
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const Finish = z.object({ finish: z.enum(FINISHES), hex: Hex });
export const PartLook = Finish.extend({
  meshes: z.array(Finish.extend({ i: z.number().int().min(0).max(5000) })).max(500).optional().describe("Per-piece overrides, by the piece's order in the GLB."),
}).meta({ id: "PartLook" });
const Loc = z.object({ fa: z.string().max(120).optional(), en: z.string().max(120).optional(), tr: z.string().max(120).optional() });
/** Built-in part types; operators add their own in `product.parts` → `kinds` (each with a role). */
export const PART_KINDS = ["body", "shoulder", "closure", "nozzle", "insert"] as const;
/**
 * How a type is placed: a body stands with its neck up; a shoulder (شانه) sits on the body's top and
 * carries its own neck; a closure (or nozzle) seats on a neck.
 */
export const PART_ROLES = ["body", "shoulder", "closure", "insert"] as const;
const PartKind = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,31}$/)
  .describe("Part type: `body`, `shoulder`, `closure`, `nozzle` (eye and lip applicators), `insert`, or a type defined in `product.parts` → `kinds`.");
const LineId = z.string().regex(/^[a-z][a-z0-9-]{0,31}$/).describe("Product line id, e.g. `tube`, `effervescent`, `jar`.");
export const CadPart = z
  .object({
    id: z.string(),
    line: z.string(),
    kind: PartKind,
    name: Loc.nullable(),
    category: z.string().nullable(),
    closure_id: z.string().nullable().describe("Tube closures only: the catalogue closure."),
    source_name: z.string(),
    source_kind: z.enum(["step", "glb"]),
    status: z.enum(["needs_review", "approved", "archived"]),
    url: z.string().describe("The converted GLB (console preview path until published)."),
    bbox: z.object({ min: z.array(z.number()), max: z.array(z.number()), size: z.array(z.number()) }).describe("Millimetres."),
    triangles: z.number(),
    parts: z.number(),
    simplified: z.boolean(),
    look: PartLook.nullable().describe("Colour and finish chosen in the studio; the site shows the part this way."),
    mounting: Mounting.nullable().describe("Body: the neck (or top rim), with `axis` pointing out of the opening and `anchorMm` at the neck top. Shoulder: seated on the body like a closure (`axis` towards the body, `anchorMm` on the face that meets the body's top), with its own `neck` for the closure. Closure: as for tube closures."),
    suggested: Suggested.nullable(),
    created_at: z.string(),
    approved_at: z.string().nullable(),
  })
  .meta({ id: "CadPart" });
const PartMeta = z.strictObject({
  line: LineId.optional(),
  kind: PartKind.optional(),
  name: Loc.optional(),
  category: z.string().max(60).nullable().optional().describe("Free grouping shown in the console and on the site (e.g. `spiral`, `child-safe`)."),
  look: PartLook.nullable().optional(),
});
const ModelId = z.object({ id: z.string().max(40) });
const PartUsage = z
  .object({
    assemblies: z.array(z.object({ id: z.string(), name: Loc })).describe("Assemblies of the parts draft that seat the part."),
    catalogue: z.boolean().describe("The tube catalogue draft places the part on a closure."),
    pages: z.array(z.object({ type: z.string(), slug: z.string(), draft: z.boolean(), published: z.boolean() })).describe("Entries (pages, landing pages…) whose draft or published version names the part."),
  })
  .meta({ id: "PartUsage" });
const NoModel = { status: 404, code: "NOT_FOUND", when: "No such model." };

const Change = z.object({ op: z.enum(["add", "remove", "replace"]), path: z.string(), old: z.unknown().optional(), new: z.unknown().optional() });
const Chart = z.object({ file: z.string(), shape: z.string().nullable(), diameters: z.array(z.number()), sizes: z.number(), closures: z.array(z.string()) });

export const CATALOGUE = {
  importCharts: route({
    id: "importTubeCharts",
    method: "POST",
    path: "/v1/manage/catalogue/tube/import",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Import Arapoush size charts into the tube catalogue",
    description:
      "Reads one or more size charts (.xlsx, one cross-section per file) and applies them to the current draft of `product.tube.catalogue`: sizes and volumes per diameter, which closures fit, and the colour families each closure comes in. Closures are matched by id, Persian name or `aliases`; unknown ones are added with a warning. Without `apply` it only previews (the changes against the draft). With `apply` it saves a new draft revision, which is published the normal way.",
    body: ImportBody,
    requestExample: { files: [{ name: "round.xlsx", data: "UEsDBBQABgAIAAAAIQ…" }], keep_missing: true, apply: false },
    responses: {
      200: {
        description: "Preview (or saved draft) with what the charts change.",
        schema: z.object({
          charts: z.array(Chart),
          warnings: z.array(z.string()).describe("Things to check: unknown wording, kept diameters, likely typos in the chart."),
          added: z.array(z.string()).describe("Ids of closures the charts introduced."),
          changes: z.array(Change).describe("Changes against the current draft."),
          base_revision_id: z.string().nullable().describe("The draft this preview was computed against."),
          revision: z.object({ id: z.string(), number: z.number() }).nullable().describe("The saved draft (apply only)."),
        }),
        example: {
          charts: [{ file: "round.xlsx", shape: "circular", diameters: [19, 25, 30, 35, 40, 50], sizes: 46, closures: ["اسکرو", "فیلیپ تاپ پیچی"] }],
          warnings: ["round.xlsx: circular Ø60 is not in the chart and was kept"],
          added: [],
          changes: [{ op: "replace", path: "/shapes[id=circular]/sizes/50[2]/status", old: "estimate", new: "chart" }],
          base_revision_id: "rev_01JD…",
          revision: null,
        },
      },
    },
    errors: [
      { status: 400, code: "NO_CHART", when: "None of the files could be read as a size chart (`warnings` says why)." },
      { status: 400, code: "VALIDATION_FAILED", when: "The result does not match the catalogue schema (`issues`)." },
      { status: 412, code: "CONFLICT_BASE_REVISION", when: "With apply: the draft changed since the preview; preview again." },
    ],
    audit: ["content.revision.create"],
    source: S,
  }),
  uploadModel: route({
    id: "uploadClosureModel",
    method: "POST",
    path: "/v1/manage/catalogue/tube/models",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Upload factory CAD (STEP/STP or GLB) for a closure",
    description:
      "Converts the file to an optimized GLB in millimetres (OpenCascade for STEP, glTF Transform for both) in a worker, stores it and returns the model for review with a mounting suggested from the geometry. Nothing reaches the website until an operator sets the mounting and approves it. With `shape` and `diameter` the model is used only at that diameter. Limits: 25 MB, 2,000,000 triangles before simplification, 90 s.",
    body: z.strictObject({
      closure: z.string().min(1).max(40).describe("Catalogue closure id."),
      shape: z.string().min(1).max(40).optional().describe("Catalogue shape id; with `diameter`, the model is used only there."),
      diameter: z.number().int().min(5).max(120).optional().describe("Tube diameter in mm."),
      name: z.string().min(1).max(200),
      data: z.string().max(35_000_000).describe("The file, base64."),
      unit: z.enum(["mm", "m"]).default("m").describe("GLB only: what one unit in the file means (glTF default: metres). STEP carries its own units."),
    }),
    responses: { 201: { description: "Converted; needs review.", schema: CadModel } },
    errors: [
      { status: 400, code: "CAD_REJECTED", when: "Not STEP/GLB, unreadable, empty, too large, too many triangles or too slow (`detail` says which)." },
      { status: 400, code: "VALIDATION_FAILED", when: "`shape` and `diameter` must come together, and the shape must offer that diameter." },
      { status: 404, code: "NOT_FOUND", when: "No closure with that id in the catalogue draft." },
    ],
    audit: ["cad.uploaded", "cad.rejected"],
    source: S,
  }),
  listModels: route({
    id: "listClosureModels",
    method: "GET",
    path: "/v1/manage/catalogue/tube/models",
    audience: "manage",
    tags,
    auth: "session",
    role: "viewer",
    summary: "Closure models, newest first",
    query: z.object({ closure: z.string().max(40).optional() }),
    responses: { 200: { description: "Models.", schema: z.array(CadModel) } },
    source: S,
  }),
  mountModel: route({
    id: "setClosureModelMounting",
    method: "PUT",
    path: "/v1/manage/catalogue/tube/models/:id/mounting",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Set how the model sits on the tube neck",
    description: "Axis, anchor point and neck diameter, read off the drawing or the preview. Required before approval; changing it on an approved model sends it back to review.",
    params: ModelId,
    body: Mounting,
    responses: { 200: { description: "Updated.", schema: CadModel } },
    errors: [NoModel],
    audit: ["cad.mounting"],
    source: S,
  }),
  approveModel: route({
    id: "approveClosureModel",
    method: "POST",
    path: "/v1/manage/catalogue/tube/models/:id/approve",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Use the model for its closure (saves a catalogue draft)",
    description:
      "Writes the model (GLB, mounting, size) on the closure in the catalogue draft: `models3d[shape][diameter]` for a per-diameter model, otherwise `model3d`. The previously approved model for the same place is archived. The website shows it after the draft is published; the parametric shape stays as the fallback.",
    params: ModelId,
    body: z.strictObject({ base_revision_id: z.string().max(40).nullable().describe("The catalogue draft you are looking at.") }),
    responses: { 200: { description: "Approved; draft saved.", schema: z.object({ model: CadModel, revision: z.object({ id: z.string(), number: z.number() }) }) } },
    errors: [
      NoModel,
      { status: 400, code: "MOUNTING_REQUIRED", when: "Set the mounting first: a model is never placed by guess." },
      { status: 412, code: "CONFLICT_BASE_REVISION", when: "The catalogue draft changed; reload." },
    ],
    audit: ["cad.approved", "content.revision.create"],
    source: S,
  }),
  uploadPart: route({
    id: "uploadPart",
    method: "POST",
    path: "/v1/manage/catalogue/parts",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Upload factory CAD for any product line (body, closure or insert)",
    description:
      "The 3D studio's parts library (S2). Converts STEP/STP or GLB like tube closures, and stores it as a part of a product line with its name and category. Bodies get a neck suggestion from the geometry too. Nothing reaches the website until an operator sets the mounting and approves it into `product.parts`. Tube closures keep their own route (`/v1/manage/catalogue/tube/models`).",
    body: z.strictObject({
      line: LineId,
      kind: PartKind,
      name: Loc.optional(),
      category: z.string().max(60).optional(),
      file_name: z.string().min(1).max(200),
      data: z.string().max(35_000_000).describe("The file, base64."),
      unit: z.enum(["mm", "m"]).default("m").describe("GLB only: what one unit in the file means."),
    }),
    requestExample: { line: "effervescent", kind: "closure", name: { fa: "درب فنری", en: "Spiral cap" }, category: "spiral", file_name: "eff-spiral-cap.step", data: "SVNPLTEwMzAzLTIx…" },
    responses: { 201: { description: "Converted; needs review.", schema: CadPart } },
    errors: [{ status: 400, code: "CAD_REJECTED", when: "Not STEP/GLB, unreadable, empty, too large, too many triangles or too slow (`detail` says which)." }],
    audit: ["cad.uploaded", "cad.rejected"],
    source: S,
  }),
  listParts: route({
    id: "listParts",
    method: "GET",
    path: "/v1/manage/catalogue/parts",
    audience: "manage",
    tags,
    auth: "session",
    role: "viewer",
    summary: "Parts library, newest first (tube closures included)",
    query: z.object({ line: z.string().max(32).optional(), kind: PartKind.optional() }),
    responses: { 200: { description: "Parts.", schema: z.array(CadPart) } },
    source: S,
  }),
  updatePart: route({
    id: "updatePart",
    method: "PUT",
    path: "/v1/manage/catalogue/parts/:id",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Rename, recategorise, recolour or move a part to another line",
    description: "Changes the name, category, line or kind. An approved part goes back to review, so the site never shows a half-edited part. Tube closures (with a catalogue closure) keep line `tube` and kind `closure`.",
    params: ModelId,
    body: PartMeta,
    responses: { 200: { description: "Updated.", schema: CadPart } },
    errors: [NoModel, { status: 400, code: "VALIDATION_FAILED", when: "A tube closure cannot change line or kind." }],
    audit: ["cad.updated"],
    source: S,
  }),
  mountPart: route({
    id: "setPartMounting",
    method: "PUT",
    path: "/v1/manage/catalogue/parts/:id/mounting",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Set a part's neck (body) or how it sits on a neck (closure)",
    description: "Required before approval; changing it on an approved part sends it back to review.",
    params: ModelId,
    body: Mounting,
    responses: { 200: { description: "Updated.", schema: CadPart } },
    errors: [NoModel],
    audit: ["cad.mounting"],
    source: S,
  }),
  approvePart: route({
    id: "approvePart",
    method: "POST",
    path: "/v1/manage/catalogue/parts/:id/approve",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Add the part to the site's parts library (saves a `product.parts` draft)",
    description:
      "Writes the part (GLB, mounting, size, name, category) into `product.parts` → `parts`, replacing the earlier version of the same part, and adds its line to `lines` if new. The website shows it after the draft is published. Tube closures uploaded for a catalogue closure can be approved here too, so studio assemblies can use them.",
    params: ModelId,
    body: z.strictObject({ base_revision_id: z.string().max(40).nullable().describe("The `product.parts` draft you are looking at.") }),
    responses: { 200: { description: "Approved; draft saved.", schema: z.object({ part: CadPart, revision: z.object({ id: z.string(), number: z.number() }) }) } },
    errors: [
      NoModel,
      { status: 400, code: "MOUNTING_REQUIRED", when: "Set the mounting first (and a shoulder's neck): a part is never placed by guess." },
      { status: 412, code: "CONFLICT_BASE_REVISION", when: "The parts draft changed; reload." },
    ],
    audit: ["cad.approved", "content.revision.create"],
    source: S,
  }),
  partUsage: route({
    id: "partUsage",
    method: "GET",
    path: "/v1/manage/catalogue/parts/:id/usage",
    audience: "manage",
    tags,
    auth: "session",
    role: "viewer",
    summary: "Where a part is used: assemblies, the tube catalogue and page blocks",
    description:
      "Read before deleting a part. `assemblies`: assemblies of the `product.parts` draft that seat it (they block the delete). `catalogue`: the tube catalogue draft places it on a closure (blocks the delete). `pages`: entries whose draft or published version names it, such as a «محصول سه‌بعدی» block (they do not block: the block shows its photo, or nothing, once the part is gone).",
    params: ModelId,
    responses: { 200: { description: "Uses.", schema: PartUsage, example: { assemblies: [{ id: "flip35-round", name: { fa: "فلیپ‌تاپ ۳۵ روی بدنهٔ گرد" } }], catalogue: false, pages: [{ type: "page.home.layout", slug: "main", draft: true, published: true }] } } },
    errors: [NoModel],
    source: S,
  }),
  deletePart: route({
    id: "deletePart",
    method: "DELETE",
    path: "/v1/manage/catalogue/parts/:id",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Delete a part from the studio (archived; removed from the `product.parts` draft)",
    description:
      "The part leaves the studio's list (status `archived`) and, if it was approved, the `product.parts` draft (a new draft revision). The site keeps showing it until that draft is published. Refused while an assembly of the draft seats it or the tube catalogue draft places it: remove those first. Page blocks that name it are not changed; check `GET …/usage` first and edit them. The converted file stays in the media store, so earlier revisions still restore.",
    params: ModelId,
    query: z.object({ base_revision_id: z.string().max(40).optional().describe("The `product.parts` draft you are looking at; leave out when there is none yet.") }),
    responses: { 200: { description: "Deleted.", schema: z.object({ part: CadPart, revision: z.object({ id: z.string(), number: z.number() }).nullable().describe("The new parts draft, or null when the part was not in it.") }) } },
    errors: [
      NoModel,
      { status: 409, code: "PART_IN_USE", when: "An assembly or the tube catalogue draft still uses the part (`uses` lists them)." },
      { status: 412, code: "CONFLICT_BASE_REVISION", when: "The parts draft changed; reload." },
    ],
    audit: ["cad.deleted", "content.revision.create"],
    source: S,
  }),
  replacePartFile: route({
    id: "replacePartFile",
    method: "PUT",
    path: "/v1/manage/catalogue/parts/:id/file",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Replace a part's model file, keeping its id, name, colour and links",
    description:
      "Converts a new STEP/STP or GLB for the same part. Its id stays, so assemblies, catalogue links and page blocks keep pointing at it. The mounting is kept as a starting point and the part goes back to review: check it on the stage and approve again for the site to get the new file. Tube closures of the catalogue are replaced in the tube catalogue instead.",
    params: ModelId,
    body: z.strictObject({
      file_name: z.string().min(1).max(200),
      data: z.string().max(35_000_000).describe("The file, base64."),
      unit: z.enum(["mm", "m"]).default("m").describe("GLB only: what one unit in the file means."),
    }),
    responses: { 200: { description: "Replaced; needs review.", schema: CadPart } },
    errors: [
      NoModel,
      { status: 400, code: "CAD_REJECTED", when: "Not STEP/GLB, unreadable, empty, too large, too many triangles or too slow." },
      { status: 400, code: "VALIDATION_FAILED", when: "A tube closure of the catalogue (`issues`: TUBE_CLOSURE)." },
    ],
    audit: ["cad.replaced", "cad.rejected"],
    source: S,
  }),
  setPartKinds: route({
    id: "setPartKinds",
    method: "PUT",
    path: "/v1/manage/catalogue/parts/kinds",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Define the part types besides the built-in ones (saves a `product.parts` draft)",
    description:
      "Body, shoulder, closure, nozzle and insert are built in. Other types (a pump, a dropper, a brush) are defined here with a name and a role: `body` (has a neck), `shoulder` (sits on a body and carries a neck), `closure` (sits on a neck) or `insert`. The list replaces `product.parts` → `kinds`. A type still used by an uploaded part cannot be removed. An old custom type whose id is now built in (such as `shoulder`) is dropped from the list and its parts follow the built-in type.",
    body: z.strictObject({
      kinds: z.array(z.strictObject({ id: PartKind, name: Loc, role: z.enum(PART_ROLES) })).max(40),
      base_revision_id: z.string().max(40).nullable().describe("The `product.parts` draft you are looking at."),
    }),
    requestExample: { kinds: [{ id: "pump", name: { fa: "پمپ", en: "Pump" }, role: "closure" }], base_revision_id: "rev_01JD…" },
    responses: { 200: { description: "Saved.", schema: z.object({ kinds: z.array(z.object({ id: z.string(), name: Loc, role: z.enum(PART_ROLES) })), revision: z.object({ id: z.string(), number: z.number() }) }) } },
    errors: [
      { status: 400, code: "VALIDATION_FAILED", when: "A built-in id, a repeated id, or a type still used by a part (`issues`: BUILTIN_KIND, DUPLICATE_KIND, KIND_IN_USE)." },
      { status: 412, code: "CONFLICT_BASE_REVISION", when: "The parts draft changed; reload." },
    ],
    audit: ["cad.kinds", "content.revision.create"],
    source: S,
  }),
  setAssemblies: route({
    id: "setPartAssemblies",
    method: "PUT",
    path: "/v1/manage/catalogue/parts/assemblies",
    audience: "manage",
    tags,
    auth: "session",
    role: "operator",
    summary: "Save the studio's assemblies: a body, an optional shoulder and a closure seated on it (saves a `product.parts` draft)",
    description:
      "An assembly is what the studio shows when a closure (or nozzle, pump…) sits on a body, optionally with a shoulder (شانه) between them: the body's neck, the shoulder's mounting and neck, and the closure's mounting put them together. The list replaces `product.parts` → `assemblies`. All parts must be approved parts of the same line (`body` may be empty: the closure alone, on the drawn tube; a shoulder needs a body). The tube catalogue's `links3d` point at these ids, so an assembly a link still uses cannot be removed.",
    body: z.strictObject({
      assemblies: z
        .array(
          z.strictObject({
            id: z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,47}$/).describe("Latin id, used by the tube catalogue's links."),
            line: LineId,
            name: Loc,
            body: z.string().max(40).optional().describe("Approved part with role `body`; leave out for the closure alone."),
            shoulder: z.string().max(40).optional().describe("Approved part with role `shoulder`, seated on the body; the closure then sits on its neck. Needs `body`."),
            closure: z.string().min(1).max(40).describe("Approved part with role `closure` (closure, nozzle, pump…)."),
          }),
        )
        .max(300),
      base_revision_id: z.string().max(40).nullable().describe("The `product.parts` draft you are looking at."),
    }),
    requestExample: { assemblies: [{ id: "flip35-round", line: "tube", name: { fa: "فلیپ‌تاپ ۳۵ روی بدنهٔ گرد" }, body: "cad_01JD…", shoulder: "cad_01JH…", closure: "cad_01JE…" }], base_revision_id: "rev_01JD…" },
    responses: {
      200: {
        description: "Saved.",
        schema: z.object({ assemblies: z.array(z.object({ id: z.string(), line: z.string(), name: Loc, body: z.string().optional(), shoulder: z.string().optional(), closure: z.string() })), revision: z.object({ id: z.string(), number: z.number() }) }),
        example: { assemblies: [{ id: "flip35-round", line: "tube", name: { fa: "فلیپ‌تاپ ۳۵ روی بدنهٔ گرد" }, body: "cad_01JD…", shoulder: "cad_01JH…", closure: "cad_01JE…" }], revision: { id: "rev_01JF…", number: 12 } },
      },
    },
    errors: [
      {
        status: 400,
        code: "VALIDATION_FAILED",
        when: "A repeated id, a part that is not approved, a part with the wrong role or line, a shoulder without a body, or an assembly the tube catalogue still links (`issues`: DUPLICATE_ASSEMBLY, UNKNOWN_PART, WRONG_ROLE, WRONG_LINE, SHOULDER_NEEDS_BODY, ASSEMBLY_IN_USE).",
      },
      { status: 412, code: "CONFLICT_BASE_REVISION", when: "The parts draft changed; reload." },
    ],
    audit: ["cad.assemblies", "content.revision.create"],
    source: S,
  }),
} as const;

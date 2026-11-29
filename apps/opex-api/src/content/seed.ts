import seed from "@arapoush/schema/generated/seed.json" with { type: "json" };
import { CONTENT_TYPES, getAt, setAt } from "@arapoush/schema";
import type { Deps } from "../app.ts";
import { audit, SYSTEM_REQUEST } from "../audit/audit.ts";
import { ulid } from "../ids.ts";
import { getEntry, getRevision, publish, registerTypes, saveDraft } from "./service.ts";

const MIGRATION = { kind: "system" as const, id: "system:migration", display: "Initial import from the website" };

/**
 * Creates any missing entry from the website's current content (generated seed) as revision 1 and
 * publishes it, so OPEX starts out serving exactly what the site shows. Existing entries are never
 * touched. Safe to run on every start.
 */
export async function seedContent(deps: Deps): Promise<string[]> {
  const { db, config } = deps;
  const tenant = config.TENANT;
  await registerTypes(db);
  const created: string[] = [];
  for (const t of CONTENT_TYPES) {
    const data = (seed as Record<string, unknown>)[t.key];
    if (!data) continue;
    await db.tx(async (q) => {
      const [exists] = await q(`SELECT 1 FROM entries WHERE tenant_id = $1 AND type_key = $2 AND slug = 'main'`, [tenant, t.key]);
      if (exists) return;
      const id = ulid("ent_");
      await q(`INSERT INTO entries (id, tenant_id, type_key, slug) VALUES ($1,$2,$3,'main')`, [id, tenant, t.key]);
      await audit(q, tenant, { action: "content.entry.create", actor: MIGRATION, request: SYSTEM_REQUEST, resource: { type: "entry", id, entry: t.key } });
      await saveDraft(q, tenant, { typeKey: t.key, data, baseRevisionId: null, actor: MIGRATION, request: SYSTEM_REQUEST, note: "Imported from the website" });
      await publish(q, tenant, { typeKey: t.key, actor: MIGRATION, request: SYSTEM_REQUEST, trigger: "seed" });
      created.push(t.key);
    });
  }
  await backfillContent(deps);
  return created;
}

/**
 * Fields added to an existing type after its entry was imported, filled from the seed so the
 * console shows what the site already draws (the site falls back to the same defaults, so nothing
 * visible changes). An entry with no pending draft gets them published; one with a pending draft
 * gets them in the draft only, so nobody's unpublished work goes live. Safe to run on every start.
 */
export const BACKFILL: { type: string; paths: string[] }[] = [{ type: "product.effervescent.page", paths: ["/layout", "/data/art", "/data/assembly"] }];

export async function backfillContent(deps: Deps): Promise<string[]> {
  const { db, config } = deps;
  const tenant = config.TENANT;
  const filled: string[] = [];
  for (const b of BACKFILL) {
    const source = (seed as Record<string, unknown>)[b.type];
    if (!source) continue;
    await db.tx(async (q) => {
      const [exists] = await q(`SELECT 1 FROM entries WHERE tenant_id = $1 AND type_key = $2 AND slug = 'main'`, [tenant, b.type]);
      if (!exists) return;
      const e = await getEntry(q, tenant, b.type, "main", true);
      if (!e.draft_revision_id) return;
      let data = (await getRevision(q, e.draft_revision_id)).data as unknown;
      const added = b.paths.filter((p) => getAt(data, p) === undefined && getAt(source, p) !== undefined);
      if (!added.length) return;
      for (const p of added) data = setAt(data, p, structuredClone(getAt(source, p)));
      const live = e.published_revision_id === e.draft_revision_id;
      await saveDraft(q, tenant, { typeKey: b.type, data, baseRevisionId: e.draft_revision_id, actor: MIGRATION, request: SYSTEM_REQUEST, note: `New fields: ${added.join(", ")}` });
      if (live) await publish(q, tenant, { typeKey: b.type, actor: MIGRATION, request: SYSTEM_REQUEST, trigger: "seed" });
      filled.push(b.type);
    });
  }
  return filled;
}

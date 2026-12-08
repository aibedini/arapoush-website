import { DELIVERY } from "./contract.ts";
import type { FormDefinition } from "@arapoush/schema";
import { publicDefinition } from "../forms/routes.ts";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import type { Deps } from "../app.ts";
import type { Config } from "../config.ts";
import { auditNow } from "../audit/audit.ts";
import { requireOperator } from "../auth/guards.ts";
import { actorOf } from "../auth/principal.ts";
import { forbidden, unauthorized } from "../http/problem.ts";
import { sha256, safeEqual, token } from "../ids.ts";
import { typeOrThrow } from "../content/service.ts";
import { getAt, setAt } from "@arapoush/schema";
import { applyItems } from "../cr/merge.ts";
import { loadSettings, publicSettings } from "../settings/service.ts";
import { mediaFiles, signMedia } from "../media/preview.ts";
import { entitlements } from "../authz/modules.ts";

/** Website page that shows each content type (first locale; the editor can switch language there). */
export function pageFor(type: string, locale = "fa") {
  if (type.startsWith("blog.post:")) return `/${locale}/blog/preview/${type.slice("blog.post:".length)}`;
  if (type === "page.printing") return `/${locale}/printing`;
  if (type === "page.about") return `/${locale}/about`;
  if (type === "page.applications") return `/${locale}/applications`;
  if (type === "page.blog") return `/${locale}/blog`;
  if (type === "page.contact") return `/${locale}/contact`;
  if (type.startsWith("product.tube.")) return `/${locale}/products/multi-layer-tube`;
  if (type.startsWith("product.effervescent.")) return `/${locale}/products/effervescent-tube`;
  return `/${locale}`;
}

// A key of its own, derived from the session secret: a preview token is useless as anything else.
const keyOf = (config: Config) => new Uint8Array(Buffer.from(sha256(`opex-preview:${config.SESSION_SECRET}`), "hex"));

/** A 30-minute preview link for the website: drafts, or drafts with one change request applied. */
export async function previewLink(config: Config, o: { sub: string; type: string; locale: string; cr?: string; query?: string; partner?: boolean }) {
  const jti = token(12);
  // Partner links (S2) only show published content plus their own change request, never other drafts.
  const jwt = await new SignJWT({ scope: "preview", type: o.type, ...(o.cr ? { cr: o.cr } : {}), ...(o.partner ? { partner: true } : {}) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(o.sub)
    .setAudience("opex-preview")
    .setIssuer(config.PUBLIC_URL)
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime("30m")
    .sign(keyOf(config));
  const url = new URL("/api/opex/preview", config.SITE_URL);
  url.searchParams.set("token", jwt);
  url.searchParams.set("path", pageFor(o.type, o.locale));
  if (o.query) url.searchParams.set("q", o.query);
  if (o.partner) url.searchParams.set("partner", "1");
  return { url: url.toString(), jti, expiresIn: 1800 };
}

/** The payload of a valid preview token, or null (expired, forged, or not a preview token). */
export async function readPreviewToken(config: Config, raw: string): Promise<{ type?: unknown; sub?: string; partner?: unknown } | null> {
  try {
    const { payload } = await jwtVerify(raw, keyOf(config), { audience: "opex-preview", issuer: config.PUBLIC_URL, algorithms: ["HS256"] });
    return payload.scope === "preview" ? payload : null;
  } catch {
    return null;
  }
}

/**
 * Draft preview (plan §10.3). The console (or AraCMS, for its own change request) asks for a link;
 * the website stores it and fetches drafts with it; every fetch re-verifies it here.
 */
export async function previewModule(app: FastifyInstance, deps: Deps) {
  const { db, config } = deps;
  const tenant = config.TENANT;

  app.post("/v1/manage/preview", { preHandler: requireOperator(deps) }, async (req) => {
    const { type, locale, cr, query } = DELIVERY.managePreview.body.parse(req.body ?? {});
    typeOrThrow(type);
    const link = await previewLink(config, { sub: req.principal!.id, type, locale, cr, query });
    await auditNow(db, tenant, { action: "content.preview", actor: actorOf(req), request: req.info, resource: { type: "entry", entry: type, cr: cr ?? null, jti: link.jti } });
    return { url: link.url, expiresIn: link.expiresIn };
  });

  const deliveryGuard = (req: FastifyRequest) => {
    const auth = req.headers.authorization ?? "";
    if (!auth.startsWith("Bearer ")) throw unauthorized();
    if (!safeEqual(auth.slice(7), config.DELIVERY_TOKEN)) throw forbidden("BAD_TOKEN", "Invalid delivery token");
  };

  // Drafts of every entry (published where there is no draft), plus a CR's items when the link names one.
  app.get("/v1/delivery/preview", async (req, reply) => {
    deliveryGuard(req);
    let payload: { scope?: unknown; cr?: unknown; partner?: unknown };
    try {
      ({ payload } = await jwtVerify(String(req.headers["opex-preview"] ?? ""), keyOf(config), { audience: "opex-preview", issuer: config.PUBLIC_URL, algorithms: ["HS256"] }));
      if (payload.scope !== "preview") throw new Error();
    } catch {
      throw unauthorized("Preview link expired");
    }
    const partner = payload.partner === true;
    const rows = await db.q<{ type_key: string; revision_id: string; number: number; data: unknown }>(
      `SELECT e.type_key, r.id AS revision_id, r.number, r.data
         FROM entries e JOIN revisions r ON r.id = ${partner ? "e.published_revision_id" : "COALESCE(e.draft_revision_id, e.published_revision_id)"}
        WHERE e.tenant_id = $1 ORDER BY e.type_key`,
      [tenant],
    );
    const entries = Object.fromEntries(rows.map((r) => [r.type_key, { revision: r.revision_id, number: r.number, data: r.data }]));
    if (typeof payload.cr === "string") {
      const items = await db.q<{ type_key: string; id: string; path: string; op: "set" | "insert" | "remove"; old_value: unknown; new_value: unknown }>(
        `SELECT e.type_key, ci.id, ci.path, ci.op, ci.old_value, ci.new_value FROM change_items ci JOIN entries e ON e.id = ci.entry_id JOIN change_requests cr ON cr.id = ci.cr_id
          WHERE ci.cr_id = $1 AND cr.tenant_id = $2 AND (ci.decision IS NULL OR ci.decision = 'approved') ORDER BY ci.position`,
        [payload.cr, tenant],
      );
      for (const type of new Set(items.map((i) => i.type_key))) {
        const e = entries[type];
        if (!e) continue;
        // Preview shows the proposal even if the draft moved on: old values are not enforced here.
        let data = e.data;
        for (const i of items.filter((x) => x.type_key === type)) {
          try {
            if (i.op === "set") data = setAt(data, i.path, i.new_value);
            else if (i.op === "insert") data = setAt(data, i.path, [...((getAt(data, i.path) as unknown[] | undefined) ?? []), i.new_value]);
            else data = applyItems(data, [{ id: i.id, path: i.path, op: "remove", old: getAt(data, i.path), value: null }]).data;
          } catch {
            // a path that no longer exists is skipped in preview
          }
        }
        e.data = data;
      }
    }
    reply.header("Cache-Control", "no-store");
    // Forms preview as drafts (the builder's "view on site").
    const forms = partner ? [] : await db.q<{ slug: string; version: number; draft: FormDefinition }>(`SELECT slug, version, draft FROM forms WHERE tenant_id = $1 AND status <> 'archived'`, [tenant]);
    for (const f of forms) (entries as Record<string, unknown>)[`form.${f.slug}`] = { revision: `form.${f.slug}@draft`, number: f.version, data: publicDefinition(f.slug, f.version, f.draft) };
    const { settings, updated } = await loadSettings(db.q, tenant);
    (entries as Record<string, unknown>)["settings.site"] = { revision: `settings@${Object.values(updated).map((u) => u.at).sort().pop() ?? "default"}`, number: 0, data: publicSettings(settings) };
    // Unpublished uploads in drafts get signed URLs, so the preview shows them before publishing.
    const used = [...mediaFiles(JSON.stringify(entries))];
    const unpublished = partner || !used.length ? [] : await db.q<{ id: string }>(`SELECT id FROM assets WHERE tenant_id = $1 AND id = ANY($2::text[]) AND status = 'clean' AND NOT public`, [tenant, used.map((f) => f.split(".")[0]!)]);
    const ids = new Set(unpublished.map((a) => a.id));
    const signed = signMedia(config, entries, new Set(used.filter((f) => ids.has(f.split(".")[0]!))));
    // The visual editor's in-place editing needs its module; without it the page opens as a plain preview.
    const edit = !partner && (await entitlements(db.q, config)).modules.has("visual_editor");
    return { preview: true, cr: payload.cr ?? null, partner, edit, entries: signed };
  });
}

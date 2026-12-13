import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { CONTENT_TYPES, getAt } from "@arapoush/schema";
import { testApp, signIn, stepUp, as } from "../testing.ts";
import { deliverPending } from "../webhooks/outbox.ts";

const TOKEN = "test-delivery-token-0123456789abcdef";
const env = () => ({ DELIVERY_TOKEN: TOKEN, MEDIA_DIR: mkdtempSync(path.join(tmpdir(), "opex-media-")), SITE_WEBHOOK_URL: "https://site.test/api/opex/revalidate", SITE_WEBHOOK_SECRET: "test-webhook-secret-0123456789" });
const bearer = { authorization: `Bearer ${TOKEN}` };

test("seed publishes the website's content; the Delivery API serves it to the site only", async () => {
  const t = await testApp(env(), { seed: true });
  try {
    const bundle = await t.app.inject({ method: "GET", url: "/v1/delivery/bundle", headers: bearer });
    assert.equal(bundle.statusCode, 200);
    const b = bundle.json();
    // Every seeded content type is published (forms ride alongside).
    assert.equal(Object.keys(b.entries).filter((k) => !k.startsWith("form.") && k !== "settings.site").length, CONTENT_TYPES.length);
    assert.equal(b.entries["settings.site"].data.indexing, true, "public site settings ride in the bundle (S3)");
    assert.ok(b.entries["form.quote"] && b.entries["form.contact"], "published forms ride in the bundle");
    assert.equal(getAt(b.entries["page.printing"].data, "/hero/title@en"), "ARAPOUSH Tube Printing Technologies");
    assert.equal((await t.app.inject({ method: "GET", url: "/v1/delivery/bundle", headers: { authorization: "Bearer wrong-token-wrong-token-wrong" } })).statusCode, 403);
    assert.equal((await t.app.inject({ method: "GET", url: "/v1/delivery/bundle" })).statusCode, 401);
    const again = await t.app.inject({ method: "GET", url: "/v1/delivery/bundle", headers: { ...bearer, "if-none-match": String(bundle.headers.etag) } });
    assert.equal(again.statusCode, 304);
  } finally {
    await t.close();
  }
});

test("draft edit → publish → delivered; stale edits are refused; rollback restores", async () => {
  const t = await testApp(env(), { seed: true });
  try {
    const op = await signIn(t.app, t, "operator");
    const entry = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/page.printing", headers: { cookie: op.cookie } })).json();
    const base = entry.draft.id;
    const edit = await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/page.printing", headers: as(op), payload: { base_revision_id: base, ops: [{ path: "/hero/title@fa", value: "فناوری‌های چاپ آراپوش" }] } });
    assert.equal(edit.statusCode, 200, edit.body);
    assert.deepEqual(edit.json().changes.map((c: { path: string }) => c.path), ["/hero/title@fa"]);
    // Someone else still holds the old base: refused, not overwritten.
    const stale = await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/page.printing", headers: as(op), payload: { base_revision_id: base, ops: [{ path: "/hero/lead@fa", value: "x" }] } });
    assert.equal(stale.statusCode, 412);
    assert.equal(stale.json().code, "CONFLICT_BASE_REVISION");

    // Not live until published.
    const live = async () => getAt((await t.app.inject({ method: "GET", url: "/v1/delivery/content/page.printing", headers: bearer })).json().data, "/hero/title@fa");
    assert.equal(await live(), "فناوری‌های چاپ روی تیوب‌های آراپوش");
    const pub = await t.app.inject({ method: "POST", url: "/v1/manage/entries/page.printing/publish", headers: as(op), payload: {} });
    assert.equal(pub.statusCode, 200, pub.body);
    assert.equal(await live(), "فناوری‌های چاپ آراپوش");

    // The website is told, with a verifiable signature.
    let got: { body: string; sig: string } | null = null;
    await deliverPending({ config: t.config, db: t.db }, t.app.log, (async (_u: string, init: RequestInit) => {
      got = { body: String(init.body), sig: String((init.headers as Record<string, string>)["opex-signature"]) };
      return new Response(null, { status: 204 });
    }) as typeof fetch);
    assert.ok(got);
    const { body, sig } = got as { body: string; sig: string };
    const [, ts, v1] = /^t=(\d+), v1=([0-9a-f]+)$/.exec(sig)!;
    assert.equal(v1, createHmac("sha256", "test-webhook-secret-0123456789").update(`${ts}.${body}`).digest("hex"));
    assert.equal(JSON.parse(body).data.entry, "page.printing");

    const revs = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/page.printing/revisions", headers: { cookie: op.cookie } })).json();
    assert.equal(revs.length, 2);
    const first = revs.find((r: { number: number }) => r.number === 1).id;
    await stepUp(t.app, op);
    const rb = await t.app.inject({ method: "POST", url: "/v1/manage/entries/page.printing/rollback", headers: as(op), payload: { revision_id: first } });
    assert.equal(rb.statusCode, 200, rb.body);
    assert.equal(await live(), "فناوری‌های چاپ روی تیوب‌های آراپوش");

    const a = (await t.db.q<{ action: string }>(`SELECT action FROM audit_events ORDER BY seq`)).map((r) => r.action);
    for (const x of ["content.revision.create", "content.publish", "content.rollback"]) assert.ok(a.includes(x), x);
  } finally {
    await t.close();
  }
});

test("locked fields, bad text and unknown fields are refused with exact paths", async () => {
  const t = await testApp(env(), { seed: true });
  try {
    const op = await signIn(t.app, t, "operator");
    const e = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.effervescent.page", headers: { cookie: op.cookie } })).json();
    const locked = await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/product.effervescent.page", headers: as(op), payload: { base_revision_id: e.draft.id, ops: [{ path: "/data/sizes[id=27x175]/h", value: 999 }] } });
    assert.equal(locked.json().code, "FIELD_LOCKED");
    const bidi = await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/product.effervescent.page", headers: as(op), payload: { base_revision_id: e.draft.id, ops: [{ path: "/productEff/title[0]@en", value: "evil‮text" }] } });
    assert.equal(bidi.statusCode, 400);
    assert.ok(bidi.json().issues.some((i: { path: string }) => i.path.includes("@en")));
    const missing = await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/product.effervescent.page", headers: as(op), payload: { base_revision_id: e.draft.id, ops: [{ path: "/nope/x", value: 1 }] } });
    assert.equal(missing.json().code, "PATH_NOT_FOUND");
    const viewer = await signIn(t.app, t, "viewer");
    assert.equal((await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/product.effervescent.page", headers: as(viewer), payload: { base_revision_id: e.draft.id, ops: [{ path: "/productEff/title[0]@en", value: "x" }] } })).statusCode, 403);
  } finally {
    await t.close();
  }
});

test("media: re-encoded on upload, private until published, active content rejected", async () => {
  const t = await testApp(env(), { seed: true });
  try {
    const op = await signIn(t.app, t, "operator");
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#09263c" } }).png().withMetadata({ exif: { IFD0: { Copyright: "secret GPS" } } }).toBuffer();
    const upload = (buf: Buffer, name: string, type: string) => {
      const boundary = "----opex";
      const payload = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: ${type}\r\n\r\n`), buf, Buffer.from(`\r\n--${boundary}--\r\n`)]);
      return t.app.inject({ method: "POST", url: "/v1/manage/media", headers: { ...as(op), "content-type": `multipart/form-data; boundary=${boundary}` }, payload });
    };
    const up = await upload(png, "hero.png", "image/png");
    assert.equal(up.statusCode, 200, up.body);
    const asset = up.json();
    assert.equal(asset.mime, "image/webp");
    assert.equal(asset.width, 40);
    assert.match(asset.url, /^\/media\/ast_[0-9A-Z]{26}\.webp$/);
    assert.equal((await t.app.inject({ method: "GET", url: asset.url })).statusCode, 404, "not public before publish");

    const e = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/page.printing", headers: { cookie: op.cookie } })).json();
    const set = await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/page.printing", headers: as(op), payload: { base_revision_id: e.draft.id, ops: [{ path: "/images/tubeGold", value: { src: asset.url, width: 40, height: 30 } }] } });
    assert.equal(set.statusCode, 200, set.body);
    await t.app.inject({ method: "POST", url: "/v1/manage/entries/page.printing/publish", headers: as(op), payload: {} });
    const served = await t.app.inject({ method: "GET", url: asset.url });
    assert.equal(served.statusCode, 200);
    assert.equal(served.headers["content-type"], "image/webp");
    const meta = await sharp(served.rawPayload).metadata();
    assert.equal(meta.exif, undefined, "metadata stripped");

    const svg = await upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), "logo.svg", "image/svg+xml");
    assert.equal(svg.json().code, "MEDIA_REJECTED");
    const pdf = await upload(Buffer.from("%PDF-1.7\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>"), "guide.pdf", "application/pdf");
    assert.equal(pdf.json().code, "MEDIA_REJECTED");
    const exe = await upload(Buffer.from("MZ\x90\x00 this is not an image at all......"), "photo.jpg", "image/jpeg");
    assert.equal(exe.json().code, "MEDIA_REJECTED", "extension and Content-Type are ignored");
  } finally {
    await t.close();
  }
});

test("media: compression is the uploader's choice; videos and fonts are kept as uploaded", async () => {
  const t = await testApp(env(), { seed: true });
  try {
    const op = await signIn(t.app, t, "operator");
    const upload = (buf: Buffer, name: string, query = "") => {
      const boundary = "----opex";
      const payload = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`), buf, Buffer.from(`\r\n--${boundary}--\r\n`)]);
      return t.app.inject({ method: "POST", url: `/v1/manage/media${query}`, headers: { ...as(op), "content-type": `multipart/form-data; boundary=${boundary}` }, payload });
    };
    // A transparent PNG stays PNG (and transparent) without compression, and becomes WebP with alpha when asked.
    const png = await sharp({ create: { width: 64, height: 48, channels: 4, background: { r: 9, g: 38, b: 60, alpha: 0.4 } } }).png().toBuffer();
    const original = (await upload(png, "cut-out.png", "?compress=original")).json();
    assert.equal(original.mime, "image/png");
    assert.match(original.url, /\.png$/);
    const raw = await t.app.inject({ method: "GET", url: `/v1/manage/media/${original.id}.png/raw`, headers: { cookie: op.cookie } });
    assert.equal(raw.statusCode, 200);
    assert.equal((await sharp(raw.rawPayload).metadata()).hasAlpha, true);
    const small = (await upload(png, "cut-out-2.png", "?compress=max")).json();
    assert.equal(small.mime, "image/webp");
    const webp = await t.app.inject({ method: "GET", url: `/v1/manage/media/${small.id}.webp/raw`, headers: { cookie: op.cookie } });
    assert.equal((await sharp(webp.rawPayload).metadata()).hasAlpha, true, "transparency kept");
    const big = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: "#efe7dd" } }).jpeg().toBuffer();
    assert.equal((await upload(big, "wide.jpg", "?compress=balanced")).json().width, 2560);
    assert.equal((await upload(big, "wide-2.jpg", "?compress=nope")).statusCode, 400);

    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(64)]);
    const video = (await upload(mp4, "hero.mp4")).json();
    assert.equal(video.mime, "video/mp4");
    assert.match(video.url, /\.mp4$/);
    const woff2 = Buffer.concat([Buffer.from("wOF2"), Buffer.alloc(64)]);
    const font = (await upload(woff2, "yekan.woff2")).json();
    assert.equal(font.mime, "font/woff2");
    assert.match(font.url, /\.woff2$/);
    const served = await t.app.inject({ method: "GET", url: `/v1/manage/media/${font.id}.woff2/raw`, headers: { cookie: op.cookie } });
    assert.equal(served.headers["content-type"], "font/woff2");
  } finally {
    await t.close();
  }
});

test("preview: the console gets a signed link; the site reads drafts only with it", async () => {
  const t = await testApp({ ...env(), SITE_URL: "https://site.test" }, { seed: true });
  try {
    const op = await signIn(t.app, t, "operator");
    const e = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/page.printing", headers: { cookie: op.cookie } })).json();
    await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/page.printing", headers: as(op), payload: { base_revision_id: e.draft.id, ops: [{ path: "/hero/title@en", value: "Draft title" }] } });
    const link = await t.app.inject({ method: "POST", url: "/v1/manage/preview", headers: as(op), payload: { type: "page.printing", locale: "en" } });
    assert.equal(link.statusCode, 200, link.body);
    const url = new URL(link.json().url);
    assert.equal(url.origin + url.pathname, "https://site.test/api/opex/preview");
    assert.equal(url.searchParams.get("path"), "/en/printing");
    const tok = url.searchParams.get("token")!;
    // A landing page (phase 8) opens at its own address; a bad slug is refused.
    const landing = await t.app.inject({ method: "POST", url: "/v1/manage/preview", headers: as(op), payload: { type: "page.landings", locale: "fa", slug: "spring-offer" } });
    assert.equal(new URL(landing.json().url).searchParams.get("path"), "/fa/spring-offer");
    assert.equal((await t.app.inject({ method: "POST", url: "/v1/manage/preview", headers: as(op), payload: { type: "page.landings", slug: "../x" } })).statusCode, 400);

    const preview = (h: Record<string, string>) => t.app.inject({ method: "GET", url: "/v1/delivery/preview", headers: { ...bearer, ...h } });
    const ok = await preview({ "opex-preview": tok });
    assert.equal(ok.statusCode, 200);
    assert.equal(getAt(ok.json().entries["page.printing"].data, "/hero/title@en"), "Draft title");
    // Tamper inside the signature (the last base64url character carries padding bits, so changing only
    // the tail can leave the decoded signature unchanged and make this check flaky).
    const sig = tok.lastIndexOf(".") + 5;
    const forged = tok.slice(0, sig) + (tok[sig] === "A" ? "B" : "A") + tok.slice(sig + 1);
    assert.equal((await preview({ "opex-preview": forged })).statusCode, 401);
    assert.equal((await t.app.inject({ method: "GET", url: "/v1/delivery/preview", headers: { "opex-preview": tok } })).statusCode, 401, "the delivery token is still required");
    // Published content is unchanged.
    const live = await t.app.inject({ method: "GET", url: "/v1/delivery/content/page.printing", headers: bearer });
    assert.equal(getAt(live.json().data, "/hero/title@en"), "ARAPOUSH Tube Printing Technologies");

    // A new upload in the draft: the preview signs its URL, so it shows before publishing.
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#e8641c" } }).png().toBuffer();
    const boundary = "----opex";
    const payload = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="new.png"\r\nContent-Type: image/png\r\n\r\n`), png, Buffer.from(`\r\n--${boundary}--\r\n`)]);
    const asset = (await t.app.inject({ method: "POST", url: "/v1/manage/media", headers: { ...as(op), "content-type": `multipart/form-data; boundary=${boundary}` }, payload })).json();
    const d = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/page.printing", headers: { cookie: op.cookie } })).json();
    const set = await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/page.printing", headers: as(op), payload: { base_revision_id: d.draft.id, ops: [{ path: "/images/tubeGold", value: { src: asset.url, width: 20, height: 20 } }] } });
    assert.equal(set.statusCode, 200, set.body);
    const src = String(getAt((await preview({ "opex-preview": tok })).json().entries["page.printing"].data, "/images/tubeGold/src"));
    assert.match(src, new RegExp(`^${asset.url.replace(/\./g, "\\.")}\\?pv=\\d{10}\\.[\\w-]{32}$`));
    const shown = await t.app.inject({ method: "GET", url: src });
    assert.equal(shown.statusCode, 200, "served with the signed preview URL");
    assert.equal(shown.headers["cache-control"], "private, no-store");
    assert.equal((await t.app.inject({ method: "GET", url: asset.url })).statusCode, 404, "still private without it");
    const bad = src.slice(0, -1) + (src.endsWith("A") ? "B" : "A");
    assert.equal((await t.app.inject({ method: "GET", url: bad })).statusCode, 404, "a forged signature is refused");
    const other = (await t.app.inject({ method: "GET", url: "/v1/delivery/content/page.printing", headers: bearer })).json();
    assert.doesNotMatch(JSON.stringify(other), /pv=/, "published delivery never signs");
  } finally {
    await t.close();
  }
});

test("locked fields: super admins are asked to confirm (STEP_UP_REQUIRED), then the edit goes through", async () => {
  const t = await testApp(env(), { seed: true });
  try {
    const admin = await signIn(t.app, t, "super_admin");
    // Age the sign-in so it no longer counts as a fresh confirmation.
    await t.db.q(`UPDATE sessions SET step_up_at = clock_timestamp() - interval '10 minutes'`);
    const e = (await t.app.inject({ method: "GET", url: "/v1/manage/entries/product.effervescent.page", headers: { cookie: admin.cookie } })).json();
    const op = { base_revision_id: e.draft.id, ops: [{ path: "/data/caps/variants[id=spiral]/parts[id=cap]/y", value: 0.15 }] };
    const first = await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/product.effervescent.page", headers: as(admin), payload: op });
    assert.equal(first.json().code, "STEP_UP_REQUIRED");
    await stepUp(t.app, admin);
    const again = await t.app.inject({ method: "PATCH", url: "/v1/manage/entries/product.effervescent.page", headers: as(admin), payload: op });
    assert.equal(again.statusCode, 200, again.body);
  } finally {
    await t.close();
  }
});

test("backfill: fields added after the import reach existing entries without publishing anyone's draft", async () => {
  const { backfillContent } = await import("./seed.ts");
  const { getEntry, getRevision, publish, saveDraft } = await import("./service.ts");
  const { SYSTEM_REQUEST } = await import("../audit/audit.ts");
  const t = await testApp({}, { seed: true });
  try {
    const actor = { kind: "system" as const, id: "system:test", display: "test" };
    const T = "product.effervescent.page";
    const strip = async () =>
      t.db.tx(async (q) => {
        const e = await getEntry(q, t.config.TENANT, T);
        const { layout: _l, ...rest } = (await getRevision(q, e.draft_revision_id!)).data as Record<string, unknown>;
        const { art: _a, assembly: _s, ...data } = rest.data as Record<string, unknown>;
        await saveDraft(q, t.config.TENANT, { typeKey: T, data: { ...rest, data }, baseRevisionId: e.draft_revision_id, actor, request: SYSTEM_REQUEST });
      });
    const state = async () => t.db.tx(async (q) => {
      const e = await getEntry(q, t.config.TENANT, T);
      return { e, draft: (await getRevision(q, e.draft_revision_id!)).data, live: (await getRevision(q, e.published_revision_id!)).data };
    });

    // An entry as imported before E1–E3, nothing pending: the fields are added and published.
    await strip();
    await t.db.tx((q) => publish(q, t.config.TENANT, { typeKey: T, actor, request: SYSTEM_REQUEST, trigger: "seed" }));
    assert.equal(getAt((await state()).live, "/layout"), undefined);
    assert.deepEqual(await backfillContent({ config: t.config, db: t.db }), [T]);
    let s = await state();
    assert.equal(s.e.draft_revision_id, s.e.published_revision_id);
    assert.equal((getAt(s.live, "/layout/sections") as unknown[]).length, 6);
    assert.equal((getAt(s.live, "/data/assembly/parts") as unknown[]).length, 5);
    assert.deepEqual(await backfillContent({ config: t.config, db: t.db }), [], "runs once");

    // A pending draft: the fields go into the draft only.
    await strip();
    const before = (await state()).e.published_revision_id;
    await backfillContent({ config: t.config, db: t.db });
    s = await state();
    assert.equal(s.e.published_revision_id, before, "the draft is not published");
    assert.notEqual(getAt(s.draft, "/layout"), undefined);

    // A size render or cap photo replaced by a non-image (a 3D model picked by mistake) is restored.
    await t.db.tx(async (q) => {
      const e = await getEntry(q, t.config.TENANT, T);
      const data = structuredClone((await getRevision(q, e.draft_revision_id!)).data) as Record<string, any>;
      data.data.sizes[0].render = { src: "/media/ast_01KB0000000000000000000000.glb" };
      data.data.caps.variants[0].photo = { src: "" };
      const { width: _w, height: _h, ...noSize } = data.data.sizes[1].render;
      data.data.sizes[1].render = noSize;
      data.data.sizes[2].id = "renamed";
      data.data.sizes[2].render = { src: "/media/ast_01KB0000000000000000000001.glb" };
      // Stored before images were checked (saveDraft refuses it now): written as a raw revision.
      const id = `rev_TEST${Date.now()}`;
      await q(`INSERT INTO revisions (id, entry_id, number, data, data_hash, parent_revision_id, author_principal_id) SELECT $1, entry_id, number + 1, $2, 'x', id, author_principal_id FROM revisions WHERE id = $3`, [id, JSON.stringify(data), e.draft_revision_id]);
      await q(`UPDATE entries SET draft_revision_id = $1 WHERE id = $2`, [id, e.id]);
    });
    await backfillContent({ config: t.config, db: t.db });
    s = await state();
    assert.match(String(getAt(s.draft, "/data/sizes[0]/render/src")), /\.(webp|png|jpe?g|avif)$/, "size render restored");
    assert.match(String(getAt(s.draft, "/data/caps/variants[0]/photo/src")), /\.(webp|png|jpe?g|avif)$/, "cap photo restored");
    assert.ok(Number(getAt(s.draft, "/data/sizes[1]/render/width")) > 0, "a render without its pixel size is restored");
    assert.match(String(getAt(s.draft, "/data/sizes[2]/render/src")), /\.webp$/, "a renamed size is matched by position");
  } finally {
    await t.close();
  }
});

test("backfill: the home stat figures reach an entry saved before they were content; a removed stat stays removed", async () => {
  const { backfillContent } = await import("./seed.ts");
  const { getEntry, getRevision, publish, saveDraft } = await import("./service.ts");
  const { SYSTEM_REQUEST } = await import("../audit/audit.ts");
  const t = await testApp({}, { seed: true });
  try {
    const actor = { kind: "system" as const, id: "system:test", display: "test" };
    const T = "page.home.partners";
    await t.db.tx(async (q) => {
      const e = await getEntry(q, t.config.TENANT, T);
      const data = structuredClone((await getRevision(q, e.draft_revision_id!)).data) as Record<string, any>;
      // As stored before 2026-12-07: labels only, and an operator had dropped the last stat.
      data.partners.stats = data.partners.stats.slice(0, 3).map(({ value: _v, suffix: _s, ...rest }: Record<string, unknown>) => rest);
      data.partners.stats[1].label.fa = "برند";
      await saveDraft(q, t.config.TENANT, { typeKey: T, data, baseRevisionId: e.draft_revision_id, actor, request: SYSTEM_REQUEST });
      await publish(q, t.config.TENANT, { typeKey: T, actor, request: SYSTEM_REQUEST, trigger: "seed" });
    });
    assert.deepEqual(await backfillContent({ config: t.config, db: t.db }), [T]);
    const live = await t.db.tx(async (q) => (await getRevision(q, (await getEntry(q, t.config.TENANT, T)).published_revision_id!)).data);
    assert.equal(getAt(live, "/partners/stats[1]/value"), 500);
    assert.equal(getAt(live, "/partners/stats[2]/suffix@en"), "B+");
    assert.equal(getAt(live, "/partners/stats[1]/label@fa"), "برند", "the operator's text is kept");
    assert.equal((getAt(live, "/partners/stats") as unknown[]).length, 3, "the removed stat is not brought back");
    assert.deepEqual(await backfillContent({ config: t.config, db: t.db }), [], "runs once");
  } finally {
    await t.close();
  }
});

test("backfill: rewritten seed copy replaces the old seed text, never an operator's own text", async () => {
  const { backfillContent, REFRESH } = await import("./seed.ts");
  const { getEntry, getRevision, publish, saveDraft } = await import("./service.ts");
  const { SYSTEM_REQUEST } = await import("../audit/audit.ts");
  const { setAt } = await import("@arapoush/schema");
  const t = await testApp({}, { seed: true });
  try {
    const actor = { kind: "system" as const, id: "system:test", display: "test" };
    const r = REFRESH.find((x) => x.type === "page.printing" && x.path === "/meta/title@fa")!;
    const other = "/meta/title@en";
    const live = async () => t.db.tx(async (q) => (await getRevision(q, (await getEntry(q, t.config.TENANT, r.type)).published_revision_id!)).data);
    const set = async (patch: [string, string][]) =>
      t.db.tx(async (q) => {
        const e = await getEntry(q, t.config.TENANT, r.type);
        let data = (await getRevision(q, e.draft_revision_id!)).data;
        for (const [p, v] of patch) data = setAt(data, p, v);
        await saveDraft(q, t.config.TENANT, { typeKey: r.type, data, baseRevisionId: e.draft_revision_id, actor, request: SYSTEM_REQUEST });
        await publish(q, t.config.TENANT, { typeKey: r.type, actor, request: SYSTEM_REQUEST, trigger: "seed" });
      });
    const fresh = getAt(await live(), r.path);
    assert.notEqual(fresh, r.was);

    // The old seed title (Persian) and an operator's own English title.
    await set([[r.path, r.was], [other, "Our own title"]]);
    assert.deepEqual(await backfillContent({ config: t.config, db: t.db }), [r.type]);
    const after = await live();
    assert.equal(getAt(after, r.path), fresh, "old seed text is replaced and published");
    assert.equal(getAt(after, other), "Our own title", "operator text stays");
    assert.deepEqual(await backfillContent({ config: t.config, db: t.db }), [], "runs once");
  } finally {
    await t.close();
  }
});

test("backfill: hero posters rendered before the real cap move to the new renders", async () => {
  const { backfillContent } = await import("./seed.ts");
  const { getEntry, getRevision, publish, saveDraft } = await import("./service.ts");
  const { SYSTEM_REQUEST } = await import("../audit/audit.ts");
  const { setAt } = await import("@arapoush/schema");
  const type = "product.effervescent.page";
  const path = "/data/images/posters/wide-rtl/src";
  const t = await testApp({}, { seed: true });
  try {
    const actor = { kind: "system" as const, id: "system:test", display: "test" };
    const live = async () => t.db.tx(async (q) => (await getRevision(q, (await getEntry(q, t.config.TENANT, type)).published_revision_id!)).data);
    const fresh = getAt(await live(), path);
    assert.match(String(fresh), /^\/images\/eff\/hero-tube-wide-rtl-[0-9a-f]{8}\.webp$/);
    await t.db.tx(async (q) => {
      const e = await getEntry(q, t.config.TENANT, type);
      const data = setAt((await getRevision(q, e.draft_revision_id!)).data, path, "/images/eff/hero-tube-wide-rtl.webp");
      await saveDraft(q, t.config.TENANT, { typeKey: type, data, baseRevisionId: e.draft_revision_id, actor, request: SYSTEM_REQUEST });
      await publish(q, t.config.TENANT, { typeKey: type, actor, request: SYSTEM_REQUEST, trigger: "seed" });
    });
    assert.ok((await backfillContent({ config: t.config, db: t.db })).includes(type));
    assert.equal(getAt(await live(), path), fresh);
  } finally {
    await t.close();
  }
});

test("media: edits are saved as a new asset (crop, rotate, flip); renames keep the URL", async () => {
  const t = await testApp(env(), { seed: true });
  try {
    const op = await signIn(t.app, t, "operator");
    const viewer = await signIn(t.app, t, "viewer");
    const boundary = "----opex";
    const png = await sharp({ create: { width: 300, height: 200, channels: 4, background: { r: 200, g: 10, b: 10, alpha: 1 } } }).png().toBuffer();
    const payload = Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="red.png"\r\nContent-Type: image/png\r\n\r\n`), png, Buffer.from(`\r\n--${boundary}--\r\n`)]);
    const src = (await t.app.inject({ method: "POST", url: "/v1/manage/media?compress=original", headers: { ...as(op), "content-type": `multipart/form-data; boundary=${boundary}` }, payload })).json();
    const edit = (body: object, who = op) => t.app.inject({ method: "POST", url: `/v1/manage/media/${src.id}/edit`, headers: as(who), payload: body });

    // Rotating 90° makes the image 200×300; the crop reads that frame.
    const r = await edit({ rotate: 90, crop: { x: 0, y: 100, width: 200, height: 150 } });
    assert.equal(r.statusCode, 200, r.body);
    const copy = r.json();
    assert.notEqual(copy.id, src.id, "the original never changes");
    assert.equal(copy.mime, "image/png", "original compression keeps the format");
    assert.equal(copy.width, 200);
    assert.equal(copy.height, 150);
    assert.equal(copy.original_name, "red-edit.png");
    const named = (await edit({ flip_h: true, name: "red-mirror.png", compress: "max" })).json();
    assert.equal(named.original_name, "red-mirror.png");
    assert.equal(named.mime, "image/webp");

    assert.equal((await edit({ crop: { x: 250, y: 0, width: 100, height: 10 } })).json().code, "BAD_CROP");
    assert.equal((await edit({ rotate: 45 })).statusCode, 400);
    assert.equal((await edit({ rotate: 90 }, viewer)).statusCode, 403);

    const ren = await t.app.inject({ method: "PATCH", url: `/v1/manage/media/${src.id}`, headers: as(op), payload: { name: "  قرمز.png " } });
    assert.equal(ren.json().original_name, "قرمز.png");
    const found = (await t.app.inject({ method: "GET", url: `/v1/manage/media?q=${encodeURIComponent("قرمز")}`, headers: { cookie: op.cookie } })).json();
    assert.equal(found[0].id, src.id);
    const missing = await t.app.inject({ method: "PATCH", url: "/v1/manage/media/ast_00000000000000000000000000", headers: as(op), payload: { name: "x" } });
    assert.equal(missing.statusCode, 404);
  } finally {
    await t.close();
  }
});

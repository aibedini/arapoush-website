import { test } from "node:test";
import assert from "node:assert/strict";
import { testApp, signIn, as, type Operator } from "../testing.ts";
import { PERMISSIONS } from "./permissions.ts";
import { MODULE_KEYS, forgetEntitlements, generateLicenseKeys, issueLicense, moduleOfPermission, modulesForRoute, readLicense, withRequirements, type LicensePayload } from "./modules.ts";
import { COMMANDS } from "../commands.ts";

const lic = (o: Partial<LicensePayload> = {}): LicensePayload => ({
  v: 1,
  licensee: "Arapoush",
  tenant: "arapoush",
  domains: [],
  modules: ["core", "website"],
  issuedAt: new Date().toISOString(),
  expiresAt: null,
  ...o,
});

test("modules: every permission belongs to one module; requirements are added", () => {
  for (const p of PERMISSIONS) assert.ok(MODULE_KEYS.has(moduleOfPermission(p.key) ?? ""), `${p.key} has no module`);
  assert.deepEqual([...withRequirements(["tube"])].sort(), ["core", "studio_3d", "tube"]);
  assert.deepEqual(modulesForRoute("/v1/manage/translate/entries/:type", "content.write", { type: "product.effervescent.page" }).sort(), ["ai_translate", "core", "effervescent"]);
  assert.deepEqual(modulesForRoute("/v1/manage/blog/ai/draft", "blog.write", {}).sort(), ["blog", "blog_ai"]);
});

test("modules: licence tokens are signed, bound to tenant and domain", () => {
  const k = generateLicenseKeys();
  const other = generateLicenseKeys();
  const at = { tenant: "arapoush", host: "arapoush.com" };
  const signed = issueLicense(lic({ domains: ["arapoush.com"] }), k.privateKey);
  assert.equal(readLicense(signed, k.publicKey, at).ok, true);
  assert.equal(readLicense(signed, k.publicKey, { ...at, host: "www.arapoush.com" }).ok, true);
  assert.deepEqual(readLicense(signed, other.publicKey, at), { ok: false, reason: "bad_signature" });
  assert.deepEqual(readLicense(signed, k.publicKey, { ...at, host: "evil.com" }), { ok: false, reason: "other_domain" });
  assert.deepEqual(readLicense(issueLicense(lic()), k.publicKey, at), { ok: false, reason: "unsigned" });
  // A payload edited after signing (a module added by hand) no longer verifies.
  const [body, sig] = signed.split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body!, "base64url").toString()), modules: ["core", "blog"] })).toString("base64url");
  assert.deepEqual(readLicense(`${forged}.${sig}`, k.publicKey, at), { ok: false, reason: "bad_signature" });
  assert.deepEqual(readLicense(issueLicense(lic({ tenant: "other" })), undefined, at), { ok: false, reason: "other_tenant" });
});

test("modules: an unlicensed module is closed in the console API, its public routes and the visual editor", async () => {
  const t = await testApp({}, { seed: true });
  try {
    const admin = await signIn(t.app, t);
    const req = (op: Operator, method: string, url: string, payload?: unknown) => t.app.inject({ method: method as "GET", url, headers: as(op), payload: payload as object });
    const delivery = { authorization: `Bearer ${t.config.DELIVERY_TOKEN}` };

    // No licence and no key: every module runs (installs from before licensing).
    let lv = (await req(admin, "GET", "/v1/manage/license")).json();
    assert.equal(lv.mode, "unlicensed");
    assert.ok(lv.modules.every((m: { licensed: boolean }) => m.licensed));
    assert.equal((await req(admin, "GET", "/v1/manage/blog/posts")).statusCode, 200);

    // A licence with core + website only.
    await COMMANDS["license:install"]!(t, [issueLicense(lic({ modules: ["core", "website"] }))]);
    lv = (await req(admin, "GET", "/v1/manage/license")).json();
    assert.equal(lv.mode, "licensed");
    assert.equal(lv.licensee, "Arapoush");
    assert.deepEqual(lv.modules.filter((m: { licensed: boolean }) => m.licensed).map((m: { key: string }) => m.key), ["core", "website"]);

    // The super admin's own view drops what does not work; routes refuse whatever the role says.
    const me = (await req(admin, "GET", "/v1/manage/auth/me")).json();
    assert.deepEqual(me.modules, ["core", "website"]);
    assert.ok(!me.permissions.includes("blog.read") && me.permissions.includes("content.read"));
    const blog = await req(admin, "GET", "/v1/manage/blog/posts");
    assert.equal(blog.statusCode, 403);
    assert.equal(blog.json().code, "MODULE_NOT_LICENSED");
    assert.deepEqual(blog.json().modules, ["blog"]);
    assert.equal((await req(admin, "GET", "/v1/manage/tickets")).json().code, "MODULE_NOT_LICENSED");
    assert.equal((await req(admin, "GET", "/v1/manage/catalogue/parts")).json().code, "MODULE_NOT_LICENSED");
    assert.equal((await req(admin, "POST", "/v1/manage/translate/entries/page.about", { from: "fa", to: ["en"] })).json().code, "MODULE_NOT_LICENSED");
    // Entries of a product page belong to its module; other pages stay with the core.
    assert.equal((await req(admin, "GET", "/v1/manage/entries/product.effervescent.page")).json().code, "MODULE_NOT_LICENSED");
    assert.equal((await req(admin, "GET", "/v1/manage/entries/page.about")).statusCode, 200);
    // Roles keep permissions of modules that are not bought (they start working once bought).
    assert.equal((await req(admin, "GET", "/v1/manage/roles")).statusCode, 200);

    // Public routes of a missing module.
    assert.equal((await t.app.inject({ method: "GET", url: "/v1/delivery/blog/posts?locale=fa", headers: delivery })).statusCode, 404);
    const partner = await t.app.inject({ method: "GET", url: "/v1/partner/me" });
    assert.equal(partner.statusCode, 403);
    assert.equal(partner.json().code, "MODULE_NOT_LICENSED");

    // The visual editor's in-place editing needs its module.
    const link = (await req(admin, "POST", "/v1/manage/preview", { type: "page.about", locale: "fa" })).json();
    const token = new URL(link.url).searchParams.get("token")!;
    const preview = await t.app.inject({ method: "GET", url: "/v1/delivery/preview", headers: { ...delivery, "opex-preview": token } });
    assert.equal(preview.json().edit, false);

    // Buying the blog opens it again.
    await COMMANDS["license:install"]!(t, [issueLicense(lic({ modules: ["core", "website", "blog", "visual_editor"] }))]);
    assert.equal((await req(admin, "GET", "/v1/manage/blog/posts")).statusCode, 200);
    assert.equal((await t.app.inject({ method: "GET", url: "/v1/delivery/blog/posts?locale=fa", headers: delivery })).statusCode, 200);
    assert.equal((await req(admin, "POST", "/v1/manage/blog/ai/suggest", { locale: "fa", title: "x" })).json().code, "MODULE_NOT_LICENSED");
    const preview2 = await t.app.inject({ method: "GET", url: "/v1/delivery/preview", headers: { ...delivery, "opex-preview": token } });
    assert.equal(preview2.json().edit, true);

    // An expired licence leaves the console read-only.
    await COMMANDS["license:install"]!(t, [issueLicense(lic({ modules: ["core", "website", "blog"], expiresAt: "2020-01-01T00:00:00.000Z" }))]);
    assert.equal((await req(admin, "GET", "/v1/manage/blog/posts")).statusCode, 200);
    const write = await req(admin, "PUT", "/v1/manage/entries/page.about", { data: {} });
    assert.equal(write.statusCode, 403);
    assert.equal(write.json().code, "LICENSE_EXPIRED");
    assert.equal((await req(admin, "GET", "/v1/manage/license")).json().expired, true);
  } finally {
    forgetEntitlements();
    await t.close();
  }
});

test("modules: with a vendor key, a missing or forged licence leaves only the core", async () => {
  const k = generateLicenseKeys();
  const t = await testApp({ OPEX_LICENSE_PUBLIC_KEY: k.publicKey, SITE_URL: "https://arapoush.com" }, { seed: true });
  try {
    const admin = await signIn(t.app, t);
    const req = (method: string, url: string) => t.app.inject({ method: method as "GET", url, headers: as(admin) });
    let lv = (await req("GET", "/v1/manage/license")).json();
    assert.equal(lv.mode, "invalid");
    assert.equal(lv.reason, "missing");
    assert.equal((await req("GET", "/v1/manage/forms")).json().code, "MODULE_NOT_LICENSED");
    assert.equal((await req("GET", "/v1/manage/entries/page.about")).statusCode, 200);

    // An unsigned licence is refused at install.
    await assert.rejects(() => COMMANDS["license:install"]!(t, [issueLicense(lic({ modules: ["forms"] }))]), /unsigned/);
    // A signed one for this domain works.
    await COMMANDS["license:install"]!(t, [issueLicense(lic({ modules: ["forms"], domains: ["arapoush.com"] }), k.privateKey)]);
    lv = (await req("GET", "/v1/manage/license")).json();
    assert.equal(lv.mode, "licensed");
    assert.equal((await req("GET", "/v1/manage/forms")).statusCode, 200);
  } finally {
    forgetEntitlements();
    await t.close();
  }
});

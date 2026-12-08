import { randomBytes } from "node:crypto";
import { readdirSync } from "node:fs";
import path from "node:path";
import { exportJWK, generateKeyPair, type JWK } from "jose";
import type { Deps } from "./app.ts";
import { createOperator } from "./auth/routes.ts";
import { seedContent } from "./content/seed.ts";
import { exportArchive, verifyArchive } from "./audit/archive.ts";
import { auditNow, SYSTEM_REQUEST } from "./audit/audit.ts";
import { enqueueWebhook } from "./webhooks/outbox.ts";
import { MODULE_KEYS, entitlements, forgetEntitlements, generateLicenseKeys, issueLicense, licenseView, readLicense, type LicensePayload } from "./authz/modules.ts";
import { addCredit, creditView, setEnforced } from "./ai/credit.ts";

const CLI_ACTOR = { kind: "system" as const, id: "cli", display: "CLI" };
/** "--name value" options after the positional arguments. */
const opt = (args: string[], name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const b64 = (n: number) => randomBytes(n).toString("base64url");

/** CLI commands (see cli.ts and docs/opex/runbooks). */
export const COMMANDS: Record<string, (deps: Deps, args: string[]) => Promise<void>> = {
  seed: async (deps) => console.log(`imported: ${(await seedContent(deps)).join(", ") || "nothing (all entries exist)"}`),

  /** reset-password <email> — the new password is read from OPEX_NEW_PASSWORD. */
  "reset-password": async (deps, [email]) => {
    const pw = process.env.OPEX_NEW_PASSWORD;
    if (!email || !pw) throw new Error("Usage: OPEX_NEW_PASSWORD=… cli reset-password <email>");
    const { hashPassword, checkPasswordPolicy } = await import("./auth/password.ts");
    const policy = await checkPasswordPolicy(pw, { email });
    if (policy) throw new Error(`Password policy: ${policy}`);
    const h = await hashPassword(pw);
    const [p] = await deps.db.q<{ id: string }>(`SELECT id FROM principals WHERE tenant_id = $1 AND email = $2 AND kind = 'operator' AND deleted_at IS NULL`, [deps.config.TENANT, email.toLowerCase()]);
    if (!p) throw new Error(`No operator with email ${email}`);
    await deps.db.tx(async (q) => {
      await q(`INSERT INTO credentials (principal_id, kind, secret, confirmed) VALUES ($1,'password',$2,true) ON CONFLICT (principal_id, kind) DO UPDATE SET secret = EXCLUDED.secret, created_at = clock_timestamp()`, [p.id, h]);
      await q(`UPDATE principals SET failed_logins = 0, locked_until = NULL WHERE id = $1`, [p.id]);
      await q(`UPDATE sessions SET revoked_at = clock_timestamp(), revoke_reason = 'password_reset_by_cli' WHERE principal_id = $1 AND revoked_at IS NULL`, [p.id]);
    });
    console.log(`password reset for ${email}; all their sessions ended`);
  },

  /** create-operator <email> <display name> <role> — the password is read from OPEX_NEW_PASSWORD. */
  "create-operator": async (deps, [email, name, role = "super_admin"]) => {
    const pw = process.env.OPEX_NEW_PASSWORD;
    if (!email || !name || !pw) throw new Error("Usage: OPEX_NEW_PASSWORD=… cli create-operator <email> <display name> [role]");
    const id = await createOperator(deps, email, name, role, pw);
    console.log(`operator ${id} created; sign in to the console to set up the authenticator`);
  },

  /** Prints fresh secrets for a new install or a rotation (docs/opex/runbooks/key-rotation.md). Nothing is stored. */
  "keys:generate": async () => {
    const { privateKey } = await generateKeyPair("ES256", { extractable: true });
    const jwk = { ...(await exportJWK(privateKey)), kid: `opex-${new Date().toISOString().slice(0, 10)}-${b64(3)}`, alg: "ES256", use: "sig" };
    console.log(`OPEX_JWT_PRIVATE_JWK='${JSON.stringify(jwk)}'`);
    console.log(`SESSION_SECRET=${b64(48)}`);
    console.log(`DELIVERY_TOKEN=${b64(32)}`);
    console.log(`SITE_WEBHOOK_SECRET=${b64(32)}`);
    console.log(`INQUIRY_KEY=${randomBytes(32).toString("base64")}`);
    console.log(`METRICS_TOKEN=${b64(32)}`);
    console.log(`RENDER_TOKEN=${b64(32)}`);
  },

  /** Writes the audit rows since the last archive to AUDIT_ARCHIVE_DIR (or the given directory). */
  "audit:archive": async (deps, [dir]) => {
    const target = dir ?? deps.config.AUDIT_ARCHIVE_DIR;
    if (!target) throw new Error("Set AUDIT_ARCHIVE_DIR or pass a directory");
    const m = await exportArchive(deps, target, 0);
    console.log(m ? `archived ${m.count} rows (${m.from}–${m.to}) → ${m.file}` : "nothing new to archive");
  },

  /**
   * audit:verify-archive <dir> <jwks-url-or-file>: checks every archive file (signature, digest, links)
   * and that the database still holds the same hashes at each archived range end.
   */
  "audit:verify-archive": async (deps, [dir, jwksSrc]) => {
    if (!dir || !jwksSrc) throw new Error("Usage: cli audit:verify-archive <dir> <jwks url or file>");
    const jwks = (jwksSrc.startsWith("http") ? await (await fetch(jwksSrc)).json() : JSON.parse((await import("node:fs")).readFileSync(jwksSrc, "utf8"))) as { keys: JWK[] };
    let bad = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".jsonl")).sort()) {
      const r = await verifyArchive(path.join(dir, f), jwks);
      let db = "";
      if (r.ok && r.manifest) {
        const [row] = await deps.db.q<{ hash: string }>(`SELECT hash FROM audit_events WHERE tenant_id = $1 AND seq = $2`, [deps.config.TENANT, r.manifest.to]);
        db = row?.hash === r.manifest.last_hash ? "db matches" : "DATABASE DIFFERS FROM ARCHIVE";
        if (row?.hash !== r.manifest.last_hash) bad++;
      } else bad++;
      console.log(`${f}: ${r.ok ? "ok" : `FAILED (${r.reason})`}${db ? `, ${db}` : ""}`);
    }
    if (bad) process.exitCode = 2;
  },

  /**
   * license:keygen — the vendor's licence key pair. Keep the private key off the customer's server;
   * put the public key in OPEX_LICENSE_PUBLIC_KEY there.
   */
  "license:keygen": async () => {
    const k = generateLicenseKeys();
    console.log(`OPEX_LICENSE_PUBLIC_KEY=${k.publicKey}`);
    console.log(`OPEX_LICENSE_PRIVATE_KEY=${k.privateKey}   # vendor only; never on the customer's server`);
  },

  /**
   * license:issue --licensee <name> --modules a,b,c [--domains example.com] [--expires 2027-12-31] [--tenant t]
   * Prints a licence token, signed with OPEX_LICENSE_PRIVATE_KEY when it is set. `--modules all` = every module.
   */
  "license:issue": async ({ config }, args) => {
    const licensee = opt(args, "licensee");
    const list = opt(args, "modules");
    if (!licensee || !list) throw new Error("Usage: cli license:issue --licensee <name> --modules core,website,… | all [--domains a.com,b.com] [--expires YYYY-MM-DD] [--tenant t]");
    const modules = list === "all" ? [...MODULE_KEYS] : list.split(",").map((m) => m.trim()).filter(Boolean);
    const unknown = modules.filter((m) => !MODULE_KEYS.has(m));
    if (unknown.length) throw new Error(`Unknown modules: ${unknown.join(", ")} (known: ${[...MODULE_KEYS].join(", ")})`);
    const expires = opt(args, "expires");
    if (expires && Number.isNaN(Date.parse(expires))) throw new Error("--expires is a date, e.g. 2027-12-31");
    const payload: LicensePayload = {
      v: 1,
      licensee,
      tenant: opt(args, "tenant") ?? config.TENANT,
      domains: (opt(args, "domains") ?? "").split(",").map((d) => d.trim().toLowerCase()).filter(Boolean),
      modules: [...new Set(["core", ...modules])],
      issuedAt: new Date().toISOString(),
      expiresAt: expires ? new Date(expires).toISOString() : null,
    };
    const key = process.env.OPEX_LICENSE_PRIVATE_KEY;
    if (!key) console.error("note: OPEX_LICENSE_PRIVATE_KEY is not set, so the licence is unsigned (accepted only while OPEX_LICENSE_PUBLIC_KEY is unset)");
    console.log(issueLicense(payload, key));
  },

  /** license:install <token> — checks the token against this server's key and domain, then stores it. */
  "license:install": async (deps, [tok]) => {
    if (!tok) throw new Error("Usage: cli license:install <token>");
    const r = readLicense(tok, deps.config.OPEX_LICENSE_PUBLIC_KEY?.trim() || undefined, { tenant: deps.config.TENANT, host: new URL(deps.config.SITE_URL).hostname });
    if (!r.ok) throw new Error(`Licence refused: ${r.reason}`);
    await deps.db.q(
      `INSERT INTO licenses (tenant_id, token, installed_by) VALUES ($1,$2,'cli')
       ON CONFLICT (tenant_id) DO UPDATE SET token = EXCLUDED.token, installed_by = EXCLUDED.installed_by, installed_at = clock_timestamp()`,
      [deps.config.TENANT, tok.trim()],
    );
    await auditNow(deps.db, deps.config.TENANT, { action: "license.install", actor: CLI_ACTOR, request: SYSTEM_REQUEST, resource: { licensee: r.payload.licensee, modules: r.payload.modules, expiresAt: r.payload.expiresAt } });
    forgetEntitlements();
    console.log(`installed: ${r.payload.licensee}, modules ${r.payload.modules.join(", ")}${r.payload.expiresAt ? `, until ${r.payload.expiresAt}` : ""} (the API picks it up within 30 seconds)`);
  },

  /** license:show — what this install may use. */
  "license:show": async ({ db, config }) => {
    const v = licenseView(await entitlements(db.q, config));
    console.log(`mode: ${v.mode}${v.licensee ? `, licensee: ${v.licensee}` : ""}${v.expiresAt ? `, expires: ${v.expiresAt}${v.expired ? " (EXPIRED)" : ""}` : ""}${v.reason ? `, reason: ${v.reason}` : ""}`);
    for (const m of v.modules) console.log(`  ${m.licensed ? "✓" : "✗"} ${m.key.padEnd(14)} ${m.label.en}`);
  },

  /** license:uninstall — back to no licence (every module runs only while OPEX_LICENSE_PUBLIC_KEY is unset). */
  "license:uninstall": async ({ db, config }) => {
    await db.q(`DELETE FROM licenses WHERE tenant_id = $1`, [config.TENANT]);
    await auditNow(db, config.TENANT, { action: "license.uninstall", actor: CLI_ACTOR, request: SYSTEM_REQUEST });
    forgetEntitlements();
    console.log("licence uninstalled");
  },

  /** ai-credit:topup <usd> [note] — adds prepaid AI credit and turns the limit on. */
  "ai-credit:topup": async (deps, [usd, ...note]) => {
    await addCredit(deps, "topup", Number(usd), note.join(" ") || null, "cli");
    await auditNow(deps.db, deps.config.TENANT, { action: "ai.credit.topup", actor: CLI_ACTOR, request: SYSTEM_REQUEST, resource: { usd: Number(usd) } });
    console.log(`balance: $${(await creditView(deps.db.q, deps.config.TENANT)).balanceUsd.toFixed(2)}`);
  },

  /** ai-credit:adjust <usd> [note] — a correction (negative takes credit away). */
  "ai-credit:adjust": async (deps, [usd, ...note]) => {
    await addCredit(deps, "adjust", Number(usd), note.join(" ") || null, "cli");
    await auditNow(deps.db, deps.config.TENANT, { action: "ai.credit.adjust", actor: CLI_ACTOR, request: SYSTEM_REQUEST, resource: { usd: Number(usd) } });
    console.log(`balance: $${(await creditView(deps.db.q, deps.config.TENANT)).balanceUsd.toFixed(2)}`);
  },

  /** ai-credit:show — balance and this month's usage. */
  "ai-credit:show": async ({ db, config }) => {
    const v = await creditView(db.q, config.TENANT);
    console.log(`limit: ${v.enforced ? "on" : "off (unlimited)"}; balance $${v.balanceUsd.toFixed(4)}; topped up $${v.toppedUpUsd.toFixed(2)}; spent $${v.spentUsd.toFixed(4)} (this month $${v.monthSpentUsd.toFixed(4)})`);
    for (const f of v.byFeature) console.log(`  ${f.feature.padEnd(14)} $${f.usd.toFixed(4)}  ${f.calls} jobs`);
  },

  /** ai-credit:limit on|off — off lets AI run past a zero balance (usage is still counted). */
  "ai-credit:limit": async ({ db, config }, [state]) => {
    if (state !== "on" && state !== "off") throw new Error("Usage: cli ai-credit:limit on|off");
    await setEnforced(db.q, config.TENANT, state === "on");
    await auditNow(db, config.TENANT, { action: "ai.credit.limit", actor: CLI_ACTOR, request: SYSTEM_REQUEST, resource: { enforced: state === "on" } });
    console.log(`AI credit limit ${state}`);
  },

  /** Asks the website to refresh every page from OPEX (after a deploy or a restore). */
  "site:revalidate": async ({ db, config }) => {
    await db.tx((q) => enqueueWebhook(q, config.TENANT, "site", "content.published", { all: true, reason: "manual" }));
    await auditNow(db, config.TENANT, { action: "site.revalidate", actor: { kind: "system", id: "cli", display: "CLI" }, request: SYSTEM_REQUEST });
    console.log("queued: the website refreshes on the next webhook delivery");
  },
};

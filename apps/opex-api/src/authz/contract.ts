import { z } from "zod";
import { Iso, IsoOrNull, Ok, route } from "../openapi/contract.ts";

const S = "authz/routes.ts";
const tags = ["Operators"];
const PermList = z.array(z.string().max(60)).max(200);
const RoleKey = z.string().regex(/^[a-z][a-z0-9_]{1,39}$/);
export const RoleBody = z.strictObject({ key: RoleKey, name: z.string().min(2).max(80), description: z.string().max(400).default(""), permissions: PermList });
export const RoleUpdate = RoleBody.omit({ key: true });
export const OperatorPermissionsBody = z.strictObject({
  allow: PermList.describe("Permissions given to this operator on top of the role."),
  deny: PermList.describe("Permissions taken away from this operator even if the role has them."),
});
const Escalation = { status: 403, code: "ESCALATION", when: "You cannot give permissions you do not have." };
const Unknown = { status: 400, code: "UNKNOWN_PERMISSION", when: "A permission key is not in the catalogue." };

const Label = z.object({ en: z.string(), fa: z.string() });

export const AUTHZ = {
  license: route({
    id: "getLicense",
    method: "GET",
    path: "/v1/manage/license",
    audience: "manage",
    tags,
    summary: "The licensed modules of this install",
    description:
      "OPEX is sold as modules. A module's console routes answer 403 MODULE_NOT_LICENSED without it (whatever the role says), and its public routes are closed. " +
      "The licence is installed on the server with the CLI (`license:install`); no console route changes it.",
    auth: "session",
    role: "viewer",
    source: S,
    responses: {
      200: {
        description: "Licence state and every module with whether it is licensed.",
        schema: z.object({
          mode: z.enum(["unlicensed", "licensed", "invalid"]).describe("unlicensed: no licence installed and none required (every module runs); invalid: a licence is required or installed but does not hold (only core runs)."),
          licensee: z.string().nullable(),
          expiresAt: z.string().nullable(),
          expired: z.boolean().describe("After the end date the console is read-only (403 LICENSE_EXPIRED on writes)."),
          reason: z.string().nullable().describe("Why an invalid licence does not hold: missing, unsigned, bad_signature, other_tenant, other_domain, malformed."),
          modules: z.array(z.object({ key: z.string(), label: Label, requires: z.array(z.string()), licensed: z.boolean() })),
        }),
        example: { mode: "licensed", licensee: "Arapoush", expiresAt: null, expired: false, reason: null, modules: [{ key: "core", label: { en: "OPEX core", fa: "هستهٔ OPEX" }, requires: [], licensed: true }, { key: "blog", label: { en: "OPEX magazine (blog)", fa: "مجلهٔ OPEX (بلاگ)" }, requires: [], licensed: false }] },
      },
    },
  }),
  permissions: route({
    id: "listPermissions",
    method: "GET",
    path: "/v1/manage/permissions",
    audience: "manage",
    tags,
    summary: "The permission catalogue and built-in roles",
    description: "Every console function has one permission. The console uses this list to draw the per-user permission editor.",
    auth: "session",
    role: "viewer",
    source: S,
    responses: {
      200: {
        description: "Catalogue, grouped by area.",
        schema: z.object({
          permissions: z.array(z.object({ key: z.string(), group: z.string(), module: z.string().describe("The module the permission belongs to (GET /v1/manage/license)."), label: z.object({ en: z.string(), fa: z.string() }), danger: z.boolean().optional() })),
          builtin: z.array(z.object({ key: z.string(), name: z.object({ en: z.string(), fa: z.string() }), permissions: z.array(z.string()) })),
          routes: z.record(z.string(), z.string()).describe("METHOD /path → permission"),
        }),
      },
    },
  }),
  operator: route({
    id: "getOperator",
    method: "GET",
    path: "/v1/manage/operators/:id",
    audience: "manage",
    tags,
    summary: "One operator: profile, security state, permissions and live sessions",
    auth: "session",
    role: "operator",
    source: S,
    params: z.object({ id: z.string().max(40) }),
    responses: {
      200: {
        description: "The operator. `sessions` is filled only for callers with sessions.manage (or for yourself); session ids are shortened.",
        schema: z.object({
          id: z.string(),
          email: z.string().nullable(),
          display_name: z.string(),
          title: z.string().nullable(),
          notes: z.string().describe("Admin-only note; empty unless you have users.update."),
          role: z.string(),
          status: z.string(),
          mfa: z.boolean(),
          last_login_at: IsoOrNull,
          locked_until: IsoOrNull,
          failed_logins: z.number().int(),
          created_at: Iso,
          created_by: z.string().nullable(),
          must_change_password: z.boolean(),
          access_expires_at: IsoOrNull,
          password_changed_at: IsoOrNull,
          perm_allow: z.array(z.string()),
          perm_deny: z.array(z.string()),
          effective: z.array(z.string()),
          manageable: z.boolean().describe("Whether you may change this operator (it has no permission you lack; super admins only by super admins)."),
          self: z.boolean(),
          sessions: z.array(z.object({ id: z.string(), ip: z.string().nullable(), user_agent: z.string().nullable(), created_at: Iso, last_seen_at: Iso })),
        }),
      },
    },
    errors: [{ status: 404, code: "NOT_FOUND", when: "No such operator (or it was deleted)." }],
  }),
  setOperatorPermissions: route({
    id: "setOperatorPermissions",
    method: "PUT",
    path: "/v1/manage/operators/:id/permissions",
    audience: "manage",
    tags,
    summary: "Set an operator's own allowed and denied permissions",
    auth: "session",
    role: "super_admin",
    stepUp: true,
    source: S,
    params: z.object({ id: z.string().max(40) }),
    body: OperatorPermissionsBody,
    responses: { 200: { description: "Saved; applies to their next request.", schema: Ok } },
    errors: [{ status: 404, code: "NOT_FOUND", when: "No such operator." }, { status: 403, code: "SELF_CHANGE", when: "You cannot change your own permissions." }, Escalation, Unknown],
    audit: ["operator.permissions"],
  }),
  roles: route({
    id: "listRoles",
    method: "GET",
    path: "/v1/manage/roles",
    audience: "manage",
    tags,
    summary: "Built-in and custom roles",
    auth: "session",
    role: "operator",
    source: S,
    responses: {
      200: {
        description: "Built-in roles first. A built-in role a super admin changed shows its changed permissions and `customized: true`.",
        schema: z.array(
          z.object({
            key: z.string(),
            name: z.string(),
            description: z.string(),
            permissions: z.array(z.string()),
            builtin: z.boolean(),
            editable: z.boolean().describe("A super admin can change its permissions (every role except super_admin)."),
            customized: z.boolean().describe("A built-in role whose permissions differ from the default."),
            members: z.number().int(),
            updated_at: Iso.nullable(),
          }),
        ),
      },
    },
  }),
  createRole: route({
    id: "createRole",
    method: "POST",
    path: "/v1/manage/roles",
    audience: "manage",
    tags,
    summary: "Create a custom role",
    auth: "session",
    role: "super_admin",
    stepUp: true,
    source: S,
    body: RoleBody,
    responses: { 200: { description: "Created.", schema: Ok } },
    errors: [{ status: 409, code: "ROLE_EXISTS", when: "The key is taken (or is a built-in role)." }, Escalation, Unknown],
    audit: ["role.create"],
  }),
  updateRole: route({
    id: "updateRole",
    method: "PUT",
    path: "/v1/manage/roles/:key",
    audience: "manage",
    tags,
    summary: "Change a role's permissions",
    description: "Custom roles: name, description and permissions. Built-in roles other than super_admin: permissions only (their name and label stay built-in); the change is kept until the role is reset with DELETE.",
    auth: "session",
    role: "super_admin",
    stepUp: true,
    source: S,
    params: z.object({ key: RoleKey }),
    body: RoleUpdate,
    responses: { 200: { description: "Saved; members get it on their next request.", schema: Ok } },
    errors: [{ status: 404, code: "NOT_FOUND", when: "No such role." }, { status: 403, code: "ROLE_LOCKED", when: "The super_admin role always has every permission." }, Escalation, Unknown],
    audit: ["role.update"],
  }),
  deleteRole: route({
    id: "deleteRole",
    method: "DELETE",
    path: "/v1/manage/roles/:key",
    audience: "manage",
    tags,
    summary: "Delete a custom role, or reset a built-in one",
    description: "For a built-in role this drops a super admin's changes and restores its default permissions.",
    auth: "session",
    role: "super_admin",
    stepUp: true,
    source: S,
    params: z.object({ key: RoleKey }),
    responses: { 200: { description: "Deleted.", schema: Ok } },
    errors: [{ status: 404, code: "NOT_FOUND", when: "No such custom role, or the built-in role has no changes to reset." }, { status: 409, code: "ROLE_IN_USE", when: "Operators still have this custom role." }],
    audit: ["role.delete", "role.reset"],
  }),
};

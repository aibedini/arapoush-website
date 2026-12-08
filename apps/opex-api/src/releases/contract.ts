import { z } from "zod";
import { route } from "../openapi/contract.ts";

const S = "releases/routes.ts";
const tags = ["Releases"];

const Change = z.object({ type: z.enum(["feat", "fix", "perf", "docs", "chore"]), text: z.string(), pr: z.number().int().optional() });
export const Release = z.object({ version: z.string(), date: z.string().describe("YYYY-MM-DD, the day it merged."), title: z.string(), changes: z.array(Change) }).meta({ id: "Release" });

export const RELEASES = {
  list: route({
    id: "listReleases",
    method: "GET",
    path: "/v1/manage/releases",
    audience: "manage",
    tags,
    auth: "session",
    role: "viewer",
    summary: "Platform release history (needs `releases.read`)",
    description:
      "The release notes (`packages/schema/releases.json`): one release per merged pull request, newest first, with its date and changes in Persian. Only operators with `releases.read` (super admins, or anyone given it) see the history; the console's «تغییرات» page reads it from here.",
    responses: {
      200: {
        description: "Current version and every release, newest first.",
        schema: z.object({ current: z.string(), releases: z.array(Release) }),
        example: { current: "1.4.1", releases: [{ version: "1.4.1", date: "2026-12-08", title: "اتصال کاتالوگ تیوب به استودیو سه‌بعدی", changes: [{ type: "feat", pr: 29, text: "…" }] }] },
      },
    },
    errors: [{ status: 403, code: "ROLE_DENIED", when: "The operator does not have `releases.read`." }],
    source: S,
  }),
} as const;

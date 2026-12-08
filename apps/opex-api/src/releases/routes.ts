import type { FastifyInstance } from "fastify";
import notes from "@arapoush/schema/releases.json" with { type: "json" };
import type { Deps } from "../app.ts";
import { requireOperator } from "../auth/guards.ts";

type Notes = { releases: { version: string; date: string; title: string; changes: { type: string; text: string; pr?: number }[] }[] };

/** Release history for the console's «تغییرات» page; gated by `releases.read` (ROUTE_PERMISSIONS). */
export async function releasesModule(app: FastifyInstance, deps: Deps) {
  const read = requireOperator(deps, "viewer");
  const { releases } = notes as Notes;
  app.get("/v1/manage/releases", { preHandler: read }, async () => ({ current: releases[0]?.version ?? "0.0.0", releases }));
}

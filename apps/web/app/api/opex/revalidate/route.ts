import { revalidatePath, revalidateTag } from "next/cache";
import { after } from "next/server";
import { replayCache, verifySignature } from "@/lib/content/webhook";
import { changedUrls, indexNowHost, indexNowKey, submitIndexNow } from "@/lib/indexnow";
import { ensureContent } from "@/lib/content";
import { siteSettings } from "@/lib/settings";
import sitemap from "@/app/sitemap";

/**
 * OPEX calls this after a publish (docs/opex/OPEX-PLAN.md §10.2). The body is signed with the shared
 * secret; old or replayed events are refused. Every page built from OPEX content is then regenerated
 * on its next visit.
 */
export const dynamic = "force-dynamic";

const fresh = replayCache();

export async function POST(req: Request) {
  const secret = process.env.OPEX_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 404 });
  const body = await req.text();
  if (body.length > 64_000 || !verifySignature(secret, req.headers.get("opex-signature"), body)) return new Response(null, { status: 401 });
  let event: { id?: unknown; event?: unknown; data?: unknown };
  try {
    event = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (typeof event.id !== "string" || !fresh(event.id)) return new Response(null, { status: 409 });
  // One tag covers the bundle every page reads; global.site changes reach every page this way too.
  revalidateTag("opex");
  // Pages prerendered while OPEX was off (the image build has no delivery token, so no fetch ran and the
  // pages carry no `opex` tag) are only reached by path: refresh every page and route under the root layout.
  revalidatePath("/", "layout");
  after(() => announce(event));
  return new Response(null, { status: 204 });
}

/**
 * IndexNow after the response: the changed pages (or the whole sitemap when the change is site-wide
 * or a journal post). Not for comments or settings, which move no page. Skipped while indexing is off
 * (staging) and on temporary hosts.
 */
async function announce(event: { event?: unknown; data?: unknown }) {
  const key = indexNowKey();
  const host = indexNowHost();
  if (!key || !host || process.env.INDEXNOW === "off") return;
  if (event.event === "blog.comment" || (event.data as { type?: unknown } | undefined)?.type === "settings") return;
  await ensureContent();
  if (!siteSettings().indexing) return;
  const urls = changedUrls(event.data) ?? (await sitemap()).map((x) => x.url);
  await submitIndexNow(urls, { key, host });
}

# Page SEO fields and search-engine notification

Every content page has a **Search and sharing (SEO)** group in OPEX (`meta`):

| Field | Used for | Notes |
|---|---|---|
| Search title | `<title>`, `og:title`, JSON-LD page name, llms.txt | Up to 60 characters shows in full in Google. |
| Search description | meta description, `og:description`, llms.txt | 70 to 160 characters, with a concrete fact. |
| Share image (Open Graph) | `og:image`, `twitter:image` | Optional; 1200 × 630. Empty: the page's main photo. Its alt text becomes `og:image:alt`. |
| Hide from search engines (noindex) | `robots: noindex, follow` | Operators only. The page also leaves the sitemap and llms.txt. |

Pages: multi-layer tube (`product.tube.page → productTube.meta`), effervescent tube
(`product.effervescent.page → productEff.meta`), printing, about, applications, contact and the journal
index (`page.* → meta`). The home page uses `global.site → meta` and `global.site → images.og`; site-wide
indexing stays in Settings → SEO. Journal posts and form pages have their own SEO fields.

Code: `apps/web/lib/pageSeo.ts` (`pageMetadata`, `isNoindex`), schema in
`packages/schema/scripts/generate.ts` (`seoMeta`).

Image alt text written in OPEX (image → alt) is used on the home applications and journal cards
(`altOf` in `apps/web/lib/content/pick.ts`); other images fall back to the title beside them.

## Seed copy refresh

`REFRESH` in `apps/opex-api/src/content/seed.ts` lists seed texts that were rewritten later. On start,
an entry that still holds the old seed text gets the new text (published if nothing is pending, else
in the draft only). Text an operator changed is never touched.

## IndexNow

See `docs/api/guides/webhooks.md`. Google does not use IndexNow; it reads `sitemap.xml` and its lastmod.

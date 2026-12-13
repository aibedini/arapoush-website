# Site loader (first-visit loading screen)

The loading screen a visitor sees on their first page of a session. The model and where it shows
are chosen in the console under **لودینگ سایت** (`/loader`), stored in `global.site` → `loader`
(`packages/schema/src/loader.ts`), and published like any other content.

## Models

| Value | Name in the console | What it does | Length on a warm cache |
|---|---|---|---|
| `logo` (default) | لوگوی سینماتیک | On deep navy the Arapoush circle draws itself large as the page's real assets load, a spark riding its open end. The red flag locks in with a flash and a ripple, the name unrolls beside the mark, then the whole logo flies into the header logo while the navy closes into it like an iris. The hero intro plays underneath. | about 2.5–3 s |
| `extrusion` | لایه‌ها | The earlier loader: the white logo is revealed as assets load, three layer lines and an odometer, then the screen leaves in three layers. | about 2.5 s |
| `minimal` | ساده و سریع | A small circle closes on the page colour, the flag clicks in, and it fades. | about 1 s |
| `none` | بدون لودینگ | No loader; the hero starts at once. | 0 |

`scope`: `home` (default) shows it only when the first page is the home page; `all` shows it on
whatever page the visitor opens first.

## Rules every model keeps

- Once per browser session (`sessionStorage` key `arapoush:intro-seen`), never with
  `prefers-reduced-motion`, never in the visual editor. Adding `?loader` to an address shows it
  again (for checking a published change).
- The circle (or bar) is a real progress meter: webfonts plus every `img[data-critical]`. A slow
  asset never holds anyone longer than 4 s (2.5 s for `minimal`); a CSS failsafe hides the loader at
  7 s if scripts never finish.
- A tap, click or key fast-forwards the `logo` model.
- Only the chosen model's code reaches the browser (`components/motion/SiteLoader.tsx`).
- Only `transform`, `opacity`, `clip-path` and the ring's dash offset (one small SVG path) animate.

## How it fits together

- `app/[locale]/layout.tsx` writes an inline head script (`loaderScript`) that runs before first
  paint and sets `no-loader` (skip) or, for the logo model, `loader-logo` on `<html>`.
  `loader-logo` hides the header logo (`[data-loader-target]`, see `app/globals.css`) until the
  flying copy lands on it.
- With scope `home` the home page renders the loader; with `all` the layout does.
- Every loader carries `data-site-loader`. The hero waits for the loader's hand-over
  (`lib/animations/intro.ts`); when no loader is on the page it starts at once.
- The mark is drawn from `LOGO_MARK` (schema package), traced from `public/images/logo.png`
  (290 × 105). If the logo image changes, trace the mark again and update `LOGO_MARK`; the console
  thumbnails use the same shapes.

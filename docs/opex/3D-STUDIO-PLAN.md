# 3D studio: product lines, parts and labels (draft for review)

Status: **draft 2026-11-28**. S1 is built; S2 onward wait for review and the client's STEP files.

The client sends factory **STEP** files (sometimes a Sketchfab link, which is view-only unless its owner
enables downloads). STEP gives exact engineering geometry but no materials, so the studio's job is:
exact shape from STEP, materials and artwork set in OPEX, and one approved result used everywhere on the
site. No photo-to-3D (ADR 0006): it guesses the parts a photo does not show.

## What exists (T2, T2.1)

- Closure STEP/GLB upload in Catalogue → 3D models, converted on the server (OpenCascade, glTF
  Transform, meshopt), mounting read off the geometry, approved into the catalogue draft.
- The site's tube viewer swaps the parametric cap for the approved model, rotated and anchored, never
  scaled.

## S1 (built 2026-11-28)

- **Label, live:** the visitor's JPG, PNG, WebP, SVG, PDF or AI artwork on the configurator's tube,
  front or all round, at real size. Read in the browser only (`lib/configurator/label.ts`,
  `components/configurator/LabelField.tsx`).
- **Console studio:** `components/studio/ModelStudio.tsx` shows each uploaded model mounted on a tube
  neck before approval, following the mounting fields live, with a half-section, the site's cap finishes,
  a body colour and a PNG snapshot. Drag turns the model (wheel or two fingers zoom); buttons give
  straight views from the front, back, sides, top and bottom, so a crooked part shows at once. Auto
  turn starts off.
- **Upload progress:** the upload shows four stages with a percent: reading the file, sending it
  (real progress, `apiUpload` in `lib/api.ts`), converting on the server (an estimate from the file
  size, labelled as such) and preparing the preview.

## S2: product lines and a parts library (built 2026-11-28)

Built: migration 013, `/v1/manage/catalogue/parts` routes, the `product.parts` entry and the console page «استودیو سه‌بعدی» (`/studio`). A closure is previewed on a real body of its line.

Today models belong to tube closures only. S2 makes them a library any product line can use.

- **Part:** id, kind, line (`tube`, `effervescent`, later jars and others),
  name (fa, en, tr), category, aliases for name matching, source STEP, converted GLB, status.
- **Body mounting contract:** a body has its neck too (axis, anchor at the neck top, neck Ø, thread).
  A closure fits a body when neck Ø and thread match. OPEX suggests the pairs; the operator confirms.
  The same contract places any closure on any body, as the tube viewer does now.
- **Line:** a list of bodies and closures with the pairs allowed, plus the page it feeds. A new line is
  data: no code, unless it needs its own configurator controls.
- **Console:** Catalogue → 3D models becomes a parts library with filters by line and kind, the
  bulk drop and name matching of T2.1, and the S1 studio showing a chosen body with a chosen closure.

**Part types (2026-11-29, migration 015):** `body`, `closure`, `nozzle` (eye, lip and other
applicators) and `insert` are built in. Operators define others (a pump, a dropper) in «انواع قطعه»
on the studio page; `PUT /v1/manage/catalogue/parts/kinds` saves them to `product.parts` → `kinds`
with a role: `body` (has a neck), `closure` (sits on a neck, like closures and nozzles) or `insert`.
Approval writes the role into each part, and the site places parts by role (`partRole` in
`apps/web/lib/parts.ts`). A type still used by a part cannot be removed. Rolling back to v1.3.0 is
safe: that release reads an unknown kind as a closure.

## S3: how a product is shown on the site (first block built 2026-11-28)

Built: the `product3d` page-builder block (body and closure ids from `product.parts`, display `both`, `model` or `photo`). Three.js loads when the block nears the screen, on idle.

- Each product, and each sample, gets `display`: `3d`, `photo` (industrial photograph) or `both`
  (photo first, a "view in 3D" switch).
- One lazy viewer component for any line (the tube viewer's loader and controls, without the tube
  configurator), so samples, product cards and pages can show the approved 3D.
- Industrial images can be rendered from the same approved parts by `apps/opex-renderer`, so photo and
  3D always match.

## S4: effervescent tube, true to the part

- The effervescent page's exploded and opening effects are drawn, not taken from the part. With the
  body and cap STEP, the scene shows the real cap (spiral or plain), its desiccant chamber and how it
  really opens, from the part's own geometry.
- Needs: the effervescent body and both caps as STEP.

## S5: artwork in OPEX

- Operators attach a client's label to a sample, as visitors do in S1; the renderer makes the
  sample's image from it, so samples can be added without a photo shoot.

## Decisions needed

1. STEP files for the effervescent body and caps, and for any other line to add next.
2. Which line comes after the effervescent tube.
3. Whether visitors' labels should also be attached to the quote automatically (today they attach the
   file in the form themselves).

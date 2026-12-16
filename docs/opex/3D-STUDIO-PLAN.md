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
  turn starts off. The studio adds nothing that looks like part of the file: the orange neck-diameter
  ring appears only when the operator turns on «حلقه قطر گلو» (off by default).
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

## S6: assemblies and the tube catalogue links (built 2026-12-08)

The studio's connection model is now used on the site.

- **Assemblies** (`product.parts` → `assemblies`, route `PUT /v1/manage/catalogue/parts/assemblies`):
  an approved closure (cap, nozzle, pump…) seated on an approved body of the same line, or alone. The
  studio's «مونتاژها» card makes them and previews them on the stage. Tube closures uploaded for the
  catalogue can now be approved into the parts library too.
- **Links** (`product.tube.catalogue` → `links3d`): this closure on this shape, at these diameters and
  lengths (empty: all), is this assembly. The most specific link wins (lengths > diameters > all). The
  catalogue's «مدل‌های سه‌بعدی» tab lists the studio's tube bodies, closures and assemblies with a 3D
  preview, edits the links, shows what a configuration resolves to and which closure × shape × diameter
  combinations have no link yet. An assembly a link uses cannot be removed.
- **Site**: `getTubeProduct()` resolves the linked assemblies from the published parts library into
  `studio`; `sceneModels()` picks the link, and `TubeScene` mounts the assembly's closure on the
  mouth and, when the assembly has a body, the studio body in place of the drawn tube (tinted with the
  visitor's body colour; printed artwork is not wrapped on a studio body). Without a link the older
  factory model, then the parametric family, is drawn as before.
- Fixed with it: factory closures were mounted with their opening facing away from the tube; they
  now sit on the neck's mouth the way the studio seats them.
- **Custom 3D families** (`product.tube.catalogue` → `families`): operators add titles (e.g. «نازل») to
  the shape and closure 3D family lists; each is drawn like a built-in `base` until a link shows the
  studio model.

## S7: shoulder (شانه) as a part (built 2026-12-15)

The tube is three parts in the factory: the body (sleeve), the shoulder and the cap. The shoulder is
now a built-in part type with its own role, `shoulder`, everywhere body and closure are handled.

- **Mounting:** a shoulder sits on the body's top like a closure (`axis` towards the body, `anchorMm`
  on the face that meets it, `neckDiameterMm` the body's diameter there) and carries its own
  `mounting.neck` (`anchorMm` at its neck top, `neckDiameterMm`), facing away from `axis`. A shoulder
  is approved only with its neck; `product.parts` → `parts[].neck` carries it to the site. No
  migration: the mounting is JSON.
- **Assemblies:** `shoulder` is optional between `body` and `closure` and needs a body (issue
  `SHOULDER_NEEDS_BODY`). The closure then seats on the shoulder's neck.
- **Console:** studio upload, part types, the mount card (seat on the body and the shoulder's neck,
  shown with «حلقه قطر گلو»), assemblies, closure previews on a shoulder (with the body under it), and
  the tube catalogue's 3D tab (a «شانه‌ها» group, assemblies shown body → shoulder → closure).
- **Site:** the tube configurator mounts the shoulder with its neck on the mouth and the studio body on
  the shoulder's seat (only with a body: on the drawn tube the drawn shoulder stays); the `product3d`
  block has a `shoulderPart` field; the effervescent exploded view seats shoulders like closures.
- An old operator-defined type whose id is `shoulder` drops out of `kinds` when the types are saved;
  its parts follow the built-in type. A type with another id (for example `shane`) keeps its role:
  change those parts' type to «شانه» in the studio, then remove the old type.

## S8: editing and deleting parts and assemblies (built 2026-12-16)

- **Edit a part**: pick it in the studio's list. Name, category, type, colour and mounting were already
  editable (cards 2–4); card «۶. جایگزینی فایل یا حذف» now also replaces the model file
  (`PUT /v1/manage/catalogue/parts/:id/file`). The id stays, so assemblies, catalogue links and page
  blocks keep pointing at it; the mounting is kept as a starting point and the part goes back to review.
  Tube closures of the catalogue change their file in the tube catalogue instead.
- **Delete a part** (`DELETE /v1/manage/catalogue/parts/:id`, permission `catalogue.approve`): the
  console first reads `GET …/parts/:id/usage`. An assembly that seats the part, or the tube catalogue
  draft placing it on a closure, blocks the delete (409 `PART_IN_USE`; the dialog names them). Pages
  whose draft or published version names it (a «محصول سه‌بعدی» block) are listed in the question; the
  block falls back to its photo once the part is gone. The part is archived (hidden from the studio)
  and removed from the `product.parts` draft; the site changes when that draft is published. The GLB
  stays in the media store, so older revisions still restore.
- **Assemblies**: «ویرایش» opens one in the form (closure, body, shoulder, names); its id is read-only
  because the tube catalogue links it by id. «حذف» asks first; the server still refuses an assembly a
  catalogue link uses (`ASSEMBLY_IN_USE`).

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

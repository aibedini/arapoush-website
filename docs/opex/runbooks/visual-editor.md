# Visual editor (P12)

Console: **Visual editor**. Pick a page, a language and a width.

- **Text:**
  - click any text on the page and type;
  - Enter, or clicking elsewhere, keeps it; Esc cancels;
  - each change saves as a **draft** after a pause.
- **Images:** click an image to replace it from the media library (images only). Images made by the
  3D renderer, and locked images for anyone but a super admin, are not replaced by a click; a notice
  says why. A new upload shows in the preview before publishing (signed draft URL).
- **Sections:**
  - the blue label on a section, or its row in the list, opens its fields on the side;
  - on every page with a section list (home, both tube pages, printing, about, applications, blog,
    contact), sections can be added, dragged (or moved with the arrows), hidden, duplicated and
    removed;
  - the section frame on the page has quick actions too: ↑ ↓ move, ⧉ duplicate (blocks), ⊘ hide;
  - badges in the list show where a section is hidden and its `#anchor`.
  - Built-in sections can only be hidden or moved. Added blocks can also be duplicated and removed.
- **Blocks:** text, image + text, call to action, FAQ (also published as FAQPage structured data),
  a form built in **Forms**, spacing, product in 3D, and (phase 5) picture gallery, key figures,
  logos, customer quotes, video (the site's own MP4/WebM under `/media` or `/videos`, loaded only
  when played), tabs (all panels are in the HTML; arrow keys switch), comparison table and
  timeline. Blocks render as server components; only tabs, forms and 3D load script.
- **Drag on the page:** the ⠿ handle on a section's frame drags it; a blue line shows where it lands.
- **Undo / redo:** Ctrl+Z / Ctrl+Y. «?» lists the keyboard shortcuts.
- **Delete:** a removed section goes at once; the notice at the bottom offers «برگردان» (undo).
- **Publish…:** opens the review before publishing. It lists every entry of the page with unpublished
  edits and the changed fields (old value struck out, new value under it). Untick an entry to leave
  it unpublished, then «انتشار الان», or pick a time and «زمان‌بندی» (the API publishes scheduled
  drafts on its own; a scheduled entry can be cancelled from the same dialog). Change requests and
  policies still apply to AraCMS, as before.
- **History:** «تاریخچه» lists each entry's versions (who, when, live or draft). «مقایسه» shows what
  would change; «بازگرداندن» copies a version into a new draft (nothing goes live until published);
  «انتشار همین نسخه» publishes an old version at once (needs step-up, like any rollback).

The slider builder (**Slider**) shares the same review, history, notices and shortcuts. It also
saves its draft on its own 1.5 s after the last change; the bar shows «در حال ذخیره…» / «پیش‌نویس
ذخیره شد», and edits made while a save is on its way are kept.

- **Section look («ظاهر بخش»):** under the selected section's fields:
  - background: a site colour (paper, cream, light grey, sky, navy), a hex colour, or an image from
    the media library; text colour light or dark on it;
  - space above and below (none, small, medium, large, extra large), set **for the width the editor
    shows**: desktop is the base, tablet and mobile override it (empty = as desktop);
  - width: full or contained; an `#anchor` other links can jump to (letters, digits, dashes);
  - hidden on desktop, tablet or mobile (CSS only, one page for all screens) and hidden per
    language (not rendered at all; a hidden FAQ also leaves the page's FAQPage structured data).
  The site only accepts site colour names, hex and plain rgb()/hsl() values, and images under
  `/images` or `/media` (`apps/web/lib/look.ts`).
- **Text being edited** gets a small bar above it: ✓ done, ✕ cancel and the text's length.
- **Text style («سبک متن»):** clicking any editable text also opens «سبک متن» at the top of the side
  panel:
  - font: «مثل طراحی», the site's own faces (Vazirmatn, Helvetica Neue, Inter, JetBrains Mono) or a
    family uploaded under Site → Fonts, chosen **for the language being edited** (each script has its
    own faces);
  - size in pixels **for the width the editor shows** (desktop is the base; tablet and mobile fall
    back to it), with a slider; weight (300 to 900); colour from the site's colours, a picker or hex;
  - «برگرداندن به طراحی اصلی» removes the style. Changes show at once and save as a draft of
    `global.site` → `textStyles` (publish the site entry to put them live).
  A style follows the text's field, so it applies in every language. On the site the same words
  elsewhere on the page get it too (the panel says how many). The site sends one CSS rule per styled
  text and a small inline script (only when styles exist) that finds the texts, so no font file is
  downloaded unless a styled text on the page uses it. Values are checked on the site
  (`packages/schema/src/textStyles.ts`): site colour names, hex or rgb() only, sizes 8 to 200 px.

Motion and the sections' own design are not editable on purpose: they keep the design, RTL and the
Lighthouse scores intact.

**Library (phase 4):** the team's shared templates, kept in the `console.library` entry (the site
never reads it; each change is saved and published at once).

- Slider: «اسلاید تازه» opens built-in templates (simple, dark with button, centred, big headline
  with layers) and the slides saved with «ذخیره در کتابخانه» on a slide's row. A new slide goes
  after the current one.
- Visual editor: «افزودن بخش» has three tabs: a new block, a block saved to the library (from a
  block's row: «ذخیره در کتابخانه»), or a copy of a block on another page. Copies are independent.
- «ظاهر بخش» starts with style presets (navy, cream with space, boxed, tight) and the team's own
  («ذخیرهٔ این ظاهر»). A preset keeps the section's anchor and hiding.

**Page layouts:** each page keeps its order in its entry: `page.home.layout` → `sections`,
`product.tube.page`, `product.effervescent.page`, `page.printing`, `page.about`,
`page.applications`, `page.blog` and `page.contact` → `layout.sections` (seed files
`apps/web/content/*-layout.json`). `closing` is the shared closing call to action: hidden, the page
shows only the footer. The page's main section (its hero, or the blog's article list) is put back
if it goes missing.

**How it works:**

- The console asks OPEX for a signed preview link with `edit=1`. The site then turns on draft mode
  and loads its small editing bridge; visitors never get it.
- The bridge matches page text and images to the draft content and reports edits back with exact
  field paths. Messages are origin-checked both ways (`OPEX_CONSOLE_ORIGIN`, `SITE_URL`).

## Slider builder canvas

Console: **Slider**. The stage is a close drawing for arranging; «نمای دقیق» shows the real hero
with the saved draft under it, at the width of the device being edited, and reloads after each save.

- **Drag** a layer: it sticks to the slide's edges, centre, the 5 % safe area and the other layers'
  anchors (a pink line shows the guide). Hold Alt to drag freely.
- **Handles** on the selected layer: the corner changes its width, the round handle on top rotates
  it (Shift: 15° steps).
- **Several layers:** Shift+click on the stage or in the list, or Ctrl+A. They move together, and the
  panel lines them up (start, centre, end, top, middle, bottom) or spaces three or more evenly.
- **Lock:** a locked layer (lock icon in the list, the menu, or the panel) cannot be dragged or
  aligned on the stage; it can still be edited in the panel. The site ignores the flag.
- **List:** drag rows to change the stacking order; double-click a name to rename it.
- **Right-click** a layer: copy, paste, duplicate, front, back, lock, hide on this device, delete.
  Ctrl+C / Ctrl+V copy layers between slides (kept in this browser).
- **Zoom** 50–200 % and «راهنما» (safe area and centre lines) in the top bar.

## Slider motion and schedule (phase 6)

- **Timeline:** under the stage, one bar per layer from its delay to the end of its entrance, on the
  slide's own time (the blue line is the end of the slide). Drag a bar to change when it starts and
  its end to change its length; one drag is one undo step. Keyboard: arrows move the start by
  0.1 s, Shift + arrows change the length.
- **Layer motion** (layer settings): easing (smooth, snappy, soft, a little bounce, springy,
  linear), motion while the slide shows (float, pulse, sway, spin; seconds per cycle) and an exit
  (fade by default, or move/zoom/hide with its own length). Loops never run with reduced motion.
- **Slide schedule and audience** (slide settings): show from / until (your computer's clock; the
  site checks at least hourly, `revalidate` = 1 h), languages (none ticked = all), and skipped on
  tablet and phone, or phone only. The first slide loads with the page, so it is never skipped.

## Quality and teamwork (phase 7)

- **Quality notes before publishing:** «بررسی پیش از انتشار» lists, under each entry, notes about
  what this draft changed (everything on a first publish): a language left empty next to a filled
  one, a block picture without a description (alt), a button with text but no link, and search
  titles over ~60 or descriptions outside 50–160 characters. They never block publishing.
- **Publish requests:** people who may edit but not publish (`content.publish` missing) get
  «درخواست انتشار…» instead; the dialog sends the chosen entries and a message. Publishers see open
  requests above the visual editor page (or as a badge in the entry bar) and «بررسی و انتشار»;
  publishing closes them.
- **Comments:** the inspector has notes for the selected section, or for the page when nothing is
  selected. Anyone who can edit can add one and mark it done; the author can remove it. Sections
  with open notes show 💬 and a count in the list.
- **Editing at the same time:** every 45 s the visual editor checks whether someone else saved a
  newer draft of the page and says who; a save that loses that race (409) says so too. Either way
  «بارگذاری نسخهٔ تازه» loads their work before you go on.
- Comments and requests live in the `console.notes` entry (console only, like the library).

## Landing pages (phase 8)

Operators make new pages in the visual editor with «صفحهٔ تازه»: a name, an address (slug), a
template (blank, product, campaign, event) and the languages the page exists in.

- Content: one entry, `page.landings` → `pages[]` (`packages/schema/src/landing.ts`). Each page has
  `slug`, `enabled`, `locales`, search fields (`title`, `description`, `image`, `noindex`), a `hero`
  and `layout.sections` (the hero, page-builder blocks and the shared `closing`). The whole list is
  operator-only.
- Address: `/<locale>/<slug>`, served by `apps/web/app/[locale]/[...rest]/page.tsx`. A slug is lower-case
  Latin letters, digits and hyphens; `LANDING_RESERVED` lists the first path segments the site uses
  (a web test checks it against `app/[locale]`). An unknown slug, an unpublished page or a language the
  page doesn't allow answers the localized 404.
- New pages start unpublished. Preview links (`POST /v1/manage/preview` with `type: page.landings`
  and `slug`) show them anyway, with `noindex`.
- Publishing: «تنظیمات صفحه» (or «روشن کردن») sets `enabled`, then publish «صفحه‌های فرود». All landing
  pages are one entry, so they publish together; deleting a page removes it from the draft and from the
  site at the next publish (History restores it).
- SEO: own title, description, canonical, hreflang for its own languages only (x-default is Persian
  when the page has it), Open Graph image (share image, else the hero picture, else the site's), a
  `WebPage` + breadcrumb JSON-LD graph. Pages join `sitemap.xml`, `llms.txt` and `llms-full.txt` unless
  `noindex`.

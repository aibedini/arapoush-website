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
  - on the home page, sections can be added, dragged (or moved with the arrows), hidden, duplicated
    and removed.
  - Built-in sections can only be hidden or moved. Added blocks can also be duplicated and removed.
- **Blocks:** text, image + text, call to action, FAQ (also published as FAQPage structured data),
  a form built in **Forms**, and spacing.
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

Layout, styles and motion are not editable on purpose: they keep the design, RTL and the Lighthouse
scores intact.

**How it works:**

- The console asks OPEX for a signed preview link with `edit=1`. The site then turns on draft mode
  and loads its small editing bridge; visitors never get it.
- The bridge matches page text and images to the draft content and reports edits back with exact
  field paths. Messages are origin-checked both ways (`OPEX_CONSOLE_ORIGIN`, `SITE_URL`).

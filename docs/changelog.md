# Changelog

Generated from the commit history by `pnpm changelog` (Conventional Commits). Phases: P0–P13 (site and OPEX), D1–D6 (documentation system).

## 2026-12

### Features

- **editors:** landing pages made in the visual editor (`3848ad5`, 2026-12-13)
- **editors:** quality notes before publishing, publish requests, comments, edit conflicts (`69b06ea`, 2026-12-13)
- **slider:** layer timeline, easing, exits and loops, slide schedule and audience (`941d01e`, 2026-12-13)
- **editors:** eight new page-builder blocks and dragging sections on the page (`73b5884`, 2026-12-13)
- **editors:** shared library of slide templates, saved sections and style presets (`c8ea9d0`, 2026-12-13)
- **editors:** visual editor for every page, section look per device and language (`89a7176`, 2026-12-13)
- **slider:** professional canvas for the slider builder (`08c0b5a`, 2026-12-13)
- **editors:** safe publishing for the slider builder and visual editor (`7dbf70d`, 2026-12-13)
- **catalogue:** link the tube catalogue to 3D studio assemblies, release history by date (#30) (`7514584`, 2026-12-08)
- **opex-console:** version number in the header and a release notes page (#28) (`e43c3c3`, 2026-12-08)
- **slider:** editable text size and fully editable slide buttons (#27) (`e0a247f`, 2026-12-08)
- **contact:** configurable locations: any map apps, one or two pictures, Persian digits (#25) (`e881981`, 2026-12-08)
- **blog:** SunEditor-style toolbar for the article editor (#24) (`97976a8`, 2026-12-08)
- **blog:** rich text editor and per-place crop and fit for featured images (#23) (`71d1b3a`, 2026-12-07)
- **media:** masonry media library with edit, crop and copy (#21) (`4e8e3d3`, 2026-12-07)
- **blog:** magazine editor upgrades, AI tools and text alignment (#17) (`3f682b8`, 2026-12-07)
- **effervescent:** resizable glass, tube and tablets in the studio and the visual editor (E6) (#19) (`87b24d1`, 2026-12-07)
- **inquiry:** quote links open the request form in a dialog; department teams hear of it on email, Telegram and Bale; studio upload progress and views (#18) (`f3c317a`, 2026-12-07)
- **visual-editor:** every page and every text, number and image is editable (#15) (`be3da6e`, 2026-12-07)
- **roles:** super admin can edit built-in role permissions (#13) (`4866991`, 2026-12-07)

### Fixes

- **editors:** notice area without a status role, so pages keep one status region (`25b96bd`, 2026-12-13)
- **studio:** orange neck ring only when the operator turns it on (#31) (`b5ca308`, 2026-12-12)
- **web:** responsive print comparison, application card links, editable button colours (#26) (`3f52c0b`, 2026-12-08)
- **ai:** DeepSeek answers reliably, long translations fit their fields, live model lists (#22) (`af93747`, 2026-12-07)
- **effervescent:** real cap from the first frame, a loading meter that counts, no compile freeze (#20) (`fc20aa2`, 2026-12-07)
- **home:** readable product cards, steady stat counters, editable stat figures (#14) (`739a892`, 2026-12-07)
- **insights:** home articles show real journal posts; card arrow aligned (#12) (`ecf7d55`, 2026-12-07)

### Performance

- **effervescent:** smaller cap model, cached models, optimized textures, compressed uploads (#16) (`942f3c9`, 2026-12-07)

### Maintenance

- **release:** v1.4.3 safe publishing in the editors (`d81ecfe`, 2026-12-13)

## 2026-11

### Features

- **effervescent:** the real cap from Arapoush's CAD file in the exploded view (E5) (#11) (`8bea89d`, 2026-11-29)
- **seo:** editable share image and noindex per page, IndexNow, tighter titles (#8) (`ea312dc`, 2026-11-29)
- **studio:** nozzle part type and operator-defined part types (#6) (`a4dcaea`, 2026-11-29)
- **effervescent:** page builder, uploadable print artwork and editable exploded parts (#5) (`4f7478c`, 2026-11-29)
- **studio:** parts library for every product line and the product3d block (#3) (`7323437`, 2026-11-28)
- visitor's label on the 3D tube and the console's 3D studio (#2) (`a8176c4`, 2026-11-28)
- **slider:** layered slider builder with per-device design, transitions and site fonts (`3311cb8`, 2026-11-22)
- **opex-console:** translate the site with AI from one page, or any page, section or post (`4804418`, 2026-11-22)
- **opex-api:** AI translation of pages, sections, blog posts and blog lists (`e07c304`, 2026-11-22)
- **blog:** switches, comments, newsletter, search, keywords, AI drafts; faster pages (`40f90d7`, 2026-11-14)
- **blog:** multilingual journal in OPEX with SEO/GEO, roles and site pages (`0dc7e0d`, 2026-11-14)
- **opex:** full user management with target protection (`4865bbf`, 2026-11-14)
- **auth:** password change UI with TOTP step-up; admin reset-password (`79ef292`, 2026-11-14)
- **web:** masonry industry grid, fitted story photos, hero copy above controls, bold headings (`7e47d4e`, 2026-11-14)
- **settings:** system overview with health, resources, storage and best-practice checks (`ee6d0c7`, 2026-11-14)

### Fixes

- **effervescent:** renamed sizes no longer fail on defaultSize; sturdier image repair (#10) (`2fc2c80`, 2026-11-29)
- **effervescent:** per-section editing, image-only pickers, hero stage controls (E4) (#9) (`3c8816b`, 2026-11-29)
- **security:** tighten content paths, slider CSS and public API surface (S6) (#7) (`6e7079d`, 2026-11-29)
- **studio:** models load in production; the 3D studio becomes the prototype's workbench (#4) (`f98c202`, 2026-11-28)
- **web:** published content reaches the live site, not only preview (#1) (`15c8bce`, 2026-11-22)
- **web,console:** hero text no longer stacks before JS; menus open reliably (`6567cf8`, 2026-11-17)
- **infra:** website gets OPEX_CONSOLE_ORIGIN at runtime, so in-place editing loads (`51ffd9a`, 2026-11-14)
- **infra:** visual editor frame, lower memory use, swap and build-cache cleanup (`ea9cea6`, 2026-11-14)
- **install:** keep the first admin password out of the log; clearer DOMAIN error (`ba97edc`, 2026-11-14)
- **infra:** renderer uses /tmp as HOME instead of a tmpfs home folder (`2fb482c`, 2026-11-14)
- **infra:** run the renderer without a read-only root filesystem (`823f92f`, 2026-11-14)
- **opex-renderer:** remove the Chromium crashpad handler from the image (`ee63cbe`, 2026-11-14)
- **infra:** renderer home folder as a world-writable tmpfs (`08addc4`, 2026-11-14)
- **opex-renderer:** disable the Chromium crash reporter in the read-only container (`9417165`, 2026-11-14)
- **opex-api:** keys:generate runs without configuration (`a0973bb`, 2026-11-14)

### Other

- keep the Chromium crashpad handler in the renderer image (`c776bc9`, 2026-11-14)

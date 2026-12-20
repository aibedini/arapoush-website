# Source of this skill

Vendored from <https://github.com/ali2000hos/persian-writing> (MIT License, see `LICENSE`),
commit `75fcdf313fab65d6d205500ca50f9cb52db25783`, skill version 1.4.0, copied on 2026-12-20.

Divan asked (2026-12-20) that all Persian writing and translation follow this guide, in this repo and
in OPEX's AI tools.

## What is here

- `SKILL.md`: the entry point, unchanged.
- `references/`: the writing parts (writing-style, orthography, content-structures,
  seo-copywriting, social-channels, academic, html-css, cleanup/). The Word/PDF/PowerPoint, font and
  image parts were left out because this repo does not produce those files; read them upstream when
  needed (`references/docx-pdf.md`, `pptx.md`, `fonts.md`, `format-skills-fa.md`).
- `scripts/fa_lint.py` (report) and `scripts/persian_cleanup.py` (fix), Python 3.8+ standard library.
  The 453K-word spell-check dictionary (`assets/persian_words.txt`) is not vendored, so
  `--spellcheck` needs `PERSIAN_WORDS=/path/to/persian_words.txt` from upstream.

```bash
python3 .claude/skills/persian-writing/scripts/fa_lint.py --check text.md
python3 .claude/skills/persian-writing/scripts/persian_cleanup.py --edit --in text.md --out text.md
```

## Where OPEX uses it

The AI tools in the console (blog drafts, SEO suggestions, translation into Persian) add a condensed
version of these rules to their prompts: `apps/opex-api/src/ai/persianWriting.ts`. It is switched on
or off, with extra house rules, in Console → هوش مصنوعی → «قواعد فارسی‌نویسی». See
`docs/opex/ai-translation.md`.

## Updating

Copy the newer files from upstream over these, update the commit above, and check that
`persianWriting.ts` still matches `SKILL.md` («Writing: the five-second summary» and
«Orthography: non-negotiables»).

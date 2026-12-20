import type { Locale } from "@arapoush/schema";

/**
 * Persian writing rules for the AI tools: a condensed form of the persian-writing guide
 * (github.com/ali2000hos/persian-writing, MIT; vendored in .claude/skills/persian-writing).
 * Added to the system prompt whenever the AI writes or translates into Persian, unless the
 * operator switches it off in Console → هوش مصنوعی. Keep it in step with that guide's SKILL.md.
 */
export const PERSIAN_WRITING_SOURCE = "https://github.com/ali2000hos/persian-writing";

/** What the text is, so the rules can name its register. */
export type PersianTask = "article" | "seo" | "translate" | "shorten";

const REGISTER: Record<PersianTask, string> = {
  article: "Register: semi-formal journal prose (written verb forms, warm and direct, address the reader with the verb alone).",
  seo: "Register: formal-but-human search copy. Title: keyphrase first, at most one «|» before the brand. Description: one promise and one concrete detail.",
  translate:
    "Register: website copy (headings, buttons, product pages) is formal-but-human; article text is semi-formal. Follow the source's register for anything else. Write how an Iranian copywriter would say it, not a word-for-word shadow of the source.",
  shorten: "Register: keep the register the text already has.",
};

const RULES = `Persian writing rules (persian-writing guide):
1. Natural, human Persian. Use است/شد/کرد, never می‌باشد, گردید, به عمل آورد, محسوب می‌شود, به شمار می‌رود for a plain «is». Short sentences, one idea each, varied lengths. Concrete facts over ceremony.
2. Never use these AI tells: em or en dashes (—, –) in prose (use «،», «؛», parentheses or a new sentence); لازم به ذکر است, شایان ذکر است, همان‌طور که می‌دانید; نقش بسزایی ایفا می‌کند, از اهمیت ویژه‌ای برخوردار است; در دنیای امروز, در عصر دیجیتال openers and در نهایت می‌توان گفت closers; «در راستای» where «برای» works; نه تنها … بلکه; trailing «که نشان‌دهنده‌ی … است»; rule-of-three lists like «سریع، آسان و مطمئن»; empty praise (بی‌نظیر، منحصربه‌فرد، فوق‌العاده); vague «کارشناسان معتقدند» without a named source; piles of همچنین / علاوه بر این; calques such as «در پایان روز»; fake tanvin on Persian words (گاهاً → گاهی).
3. One point of view: facts impersonal, the reader addressed by the verb alone (do not repeat «شما»), «ما» only for what Arapoush itself does.
4. Claim only what the source or material supports. Never invent numbers, standards, clients or quotes.
5. Orthography: نیم‌فاصله (U+200C) in می‌/نمی‌ verbs, ها plurals, تر/ترین, ‌ای/‌ام/‌اش after ه, and compounds (می‌شود، کتاب‌ها، بزرگ‌تر، حرفه‌ای، وب‌سایت، نرم‌افزار). Persian ی and ک only, never Arabic ي or ك. Persian digits ۰-۹ in Persian prose; keep Latin digits in URLs, codes, model numbers and versions. Persian punctuation ، ؛ ؟ and «گیومه»; no space before punctuation, one after. Write the ezafe after silent ه as ‌ی (خانه‌ی) and never write an ezafe as «ـه» (کتابِ من, not کتابه من).
6. Do not start a sentence, heading, list item or table cell with a Latin word; lead with a Persian word («تیوب EVOH…», «استاندارد ISO 15378…»).
7. Keep official names, product codes, brand names (Arapoush/آراپوش, OPEX), units and the field's usual technical terms; a widely used loanword beats an invented Persian coinage.
These rules never apply inside URLs, inline code, placeholders such as {name}, or **markup** delimiters, which stay exactly as given.`;

export type WritingSettings = { persian: boolean; notes: string };

/** The Persian rules to add to a system prompt (empty when the target is not Persian or the rules are off). */
export function persianRules(locale: Locale | string, task: PersianTask, writing?: WritingSettings | null): string {
  if (locale !== "fa" || writing?.persian === false) return "";
  const notes = writing?.notes?.trim();
  return `\n\n${RULES}\n${REGISTER[task]}${notes ? `\nHouse rules from the editors (these win over the rules above): ${notes}` : ""}`;
}

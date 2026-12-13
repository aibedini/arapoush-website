import type { ReactNode } from "react";
import { isBlockKind, type BlockKind, type PageSectionDef } from "@arapoush/schema";
import type { Dictionary, Locale } from "@/lib/i18n";
import type { PageSection } from "@/lib/pageLayouts";
import EditScope from "@/components/opex/EditScope";
import Block from "@/components/sections/blocks/Block";
import SectionFrame from "./SectionFrame";

/**
 * A page's sections in the operator's order (phase 3). `render` draws the page's own sections;
 * page-builder blocks render from their props. Each is marked for the visual editor and placed by
 * its look. The shared closing call to action stays outside (the page renders ContactCTA).
 */
export default function PageSections({ layout, defs, entry, edit, t, locale, render, at = "/layout/sections" }: {
  layout: PageSection[];
  defs: Record<string, PageSectionDef>;
  entry: string;
  edit: boolean;
  t: Dictionary;
  locale: Locale;
  render: (section: PageSection) => ReactNode;
  /** Where the section list lives in `entry` (landing pages: `/pages[id=…]/layout/sections`). */
  at?: string;
}) {
  return (
    <>
      {layout.map((sec, i) => {
        if (!sec.enabled || sec.type === "closing") return null;
        const block = isBlockKind(sec.type);
        const def = block ? undefined : defs[sec.type];
        const body = block ? <Block kind={sec.type as BlockKind} id={sec.id} props={sec.props ?? {}} t={t} locale={locale} /> : render(sec);
        if (body == null) return null;
        return (
          <EditScope key={sec.id} on={edit} section={sec.id} label={def?.label ?? sec.type} entry={block ? entry : (def?.entry ?? entry)} base={block ? `${at}[${i}]/props` : undefined}>
            <SectionFrame look={sec.look} locale={locale}>{body}</SectionFrame>
          </EditScope>
        );
      })}
    </>
  );
}

/** Whether the shared closing call to action shows (otherwise only the footer). */
export const closingOn = (layout: PageSection[]) => layout.find((s) => s.type === "closing")?.enabled === true;

/** Whether a section of this type shows on the page in this language (for structured data). */
export const shown = (layout: PageSection[], type: string, locale: Locale) =>
  layout.some((s) => s.type === type && s.enabled && !s.look?.hideLocales?.includes(locale));

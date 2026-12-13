import aboutLayout from "@/content/about-layout.json";
import printingLayout from "@/content/printing-layout.json";
import applicationsLayout from "@/content/applications-layout.json";
import contactLayout from "@/content/contact-layout.json";
import blogLayout from "@/content/blog-layout.json";
import { ABOUT_SECTIONS, APPLICATIONS_SECTIONS, BLOG_PAGE_SECTIONS, CONTACT_SECTIONS, PRINTING_SECTIONS, type PageSectionDef } from "@arapoush/schema";
import { entry } from "@/lib/content";
import { normalizeLayout, type TubeSection } from "@/lib/configurator/layout";

export type PageSection = TubeSection;

/**
 * Phase 3: section order, visibility and look of the about, printing, applications, contact and
 * blog pages. OPEX `page.X` → layout, or content/X-layout.json. Each page keeps the section it is
 * about (the hero, or the blog's article list).
 */
const PAGES = {
  about: { entry: "page.about", sections: ABOUT_SECTIONS, fallback: aboutLayout, keep: "hero", always: false },
  printing: { entry: "page.printing", sections: PRINTING_SECTIONS, fallback: printingLayout, keep: "hero", always: false },
  applications: { entry: "page.applications", sections: APPLICATIONS_SECTIONS, fallback: applicationsLayout, keep: "hero", always: false },
  contact: { entry: "page.contact", sections: CONTACT_SECTIONS, fallback: contactLayout, keep: "hero", always: false },
  blog: { entry: "page.blog", sections: BLOG_PAGE_SECTIONS, fallback: blogLayout, keep: "list", always: true },
} as const satisfies Record<string, { entry: string; sections: Record<string, PageSectionDef>; fallback: { sections: unknown[] }; keep: string; always: boolean }>;

export type LayoutPageKey = keyof typeof PAGES;

export function getPageLayout(page: LayoutPageKey): PageSection[] {
  const p = PAGES[page];
  const raw = entry<{ layout?: { sections?: unknown[] } }>(p.entry)?.layout?.sections ?? p.fallback.sections;
  return normalizeLayout(raw, p.sections, { id: p.keep, type: p.keep, enabled: true }, 0, p.always);
}

export const pageLayoutDef = (page: LayoutPageKey) => PAGES[page];

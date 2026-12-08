"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/lib/i18n";
import type { PublicForm } from "@/lib/forms";

const loadDialog = () => import("./InquiryDialog");
const forms = new Map<string, Promise<PublicForm>>();
/** Another published form, loaded once per page. */
const loadForm = (slug: string) => {
  let p = forms.get(slug);
  if (!p) {
    p = fetch(`/api/forms/${slug}`).then((r) => (r.ok ? (r.json() as Promise<PublicForm>) : Promise.reject(new Error(String(r.status)))));
    p.catch(() => forms.delete(slug));
    forms.set(slug, p);
  }
  return p;
};
const InquiryDialog = dynamic(loadDialog, { ssr: false });

/** What an inquiry link may preset (data attributes on the link). */
export type InquiryAsk = { department?: string; subject?: string; form?: PublicForm };

type Props = { form: PublicForm; t: Dictionary["forms"]; locale: string; email: string };

/**
 * Every "request a quote" link on the site opens the request form in a dialog. Links stay real links
 * (to the contact page's form) and carry `data-inquiry`; one listener on the document takes them, so
 * there is no per-button code. The dialog's code loads on hover or focus of such a link, or on click.
 * Optional `data-inquiry-department` preselects a department, `data-inquiry-subject` names the subject.
 * `data-inquiry-form="<slug>"` opens another published form instead (its definition loads on click
 * from /api/forms/<slug>); if it cannot load, the link goes to its own address.
 */
export default function InquiryLauncher({ form, t, locale, email }: Props) {
  const [ask, setAsk] = useState<InquiryAsk | null>(null);
  const [mounted, setMounted] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const link = (e: Event) => (e.target instanceof Element ? (e.target.closest("[data-inquiry]") as HTMLElement | null) : null);
    const warm = (e: Event) => {
      const a = link(e);
      if (!a) return;
      void loadDialog();
      const slug = a.dataset.inquiryForm;
      if (slug && slug !== form.slug && /^[a-z0-9][a-z0-9-]{1,39}$/.test(slug)) loadForm(slug).catch(() => {});
    };
    const click = (e: MouseEvent) => {
      const a = link(e);
      // New tab, new window or a modified click: the link does its own job (the contact page).
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      opener.current = a;
      const base = { department: a.dataset.inquiryDepartment || undefined, subject: a.dataset.inquirySubject || undefined };
      const slug = a.dataset.inquiryForm;
      if (!slug || slug === form.slug || !/^[a-z0-9][a-z0-9-]{1,39}$/.test(slug)) {
        setMounted(true);
        setAsk(base);
        return;
      }
      const href = (a as HTMLAnchorElement).href;
      void loadForm(slug)
        .then((f) => {
          setMounted(true);
          setAsk({ ...base, form: f });
        })
        .catch(() => {
          if (href) window.location.href = href;
        });
    };
    document.addEventListener("pointerover", warm, { passive: true });
    document.addEventListener("focusin", warm);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("pointerover", warm);
      document.removeEventListener("focusin", warm);
      document.removeEventListener("click", click);
    };
  }, [form.slug]);

  if (!mounted) return null;
  return (
    <InquiryDialog
      form={ask?.form ?? form}
      t={t}
      locale={locale}
      email={email}
      ask={ask}
      onClose={() => setAsk(null)}
      returnFocus={() => opener.current?.focus()}
    />
  );
}

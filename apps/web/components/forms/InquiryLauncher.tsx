"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/lib/i18n";
import type { PublicForm } from "@/lib/forms";

const loadDialog = () => import("./InquiryDialog");
const InquiryDialog = dynamic(loadDialog, { ssr: false });

/** What an inquiry link may preset (data attributes on the link). */
export type InquiryAsk = { department?: string; subject?: string };

type Props = { form: PublicForm; t: Dictionary["forms"]; locale: string; email: string };

/**
 * Every "request a quote" link on the site opens the request form in a dialog. Links stay real links
 * (to the contact page's form) and carry `data-inquiry`; one listener on the document takes them, so
 * there is no per-button code. The dialog's code loads on hover or focus of such a link, or on click.
 * Optional `data-inquiry-department` preselects a department, `data-inquiry-subject` names the subject.
 */
export default function InquiryLauncher({ form, t, locale, email }: Props) {
  const [ask, setAsk] = useState<InquiryAsk | null>(null);
  const [mounted, setMounted] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const link = (e: Event) => (e.target instanceof Element ? (e.target.closest("[data-inquiry]") as HTMLElement | null) : null);
    const warm = (e: Event) => void (link(e) && loadDialog());
    const click = (e: MouseEvent) => {
      const a = link(e);
      // New tab, new window or a modified click: the link does its own job (the contact page).
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      opener.current = a;
      setMounted(true);
      setAsk({ department: a.dataset.inquiryDepartment || undefined, subject: a.dataset.inquirySubject || undefined });
    };
    document.addEventListener("pointerover", warm, { passive: true });
    document.addEventListener("focusin", warm);
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("pointerover", warm);
      document.removeEventListener("focusin", warm);
      document.removeEventListener("click", click);
    };
  }, []);

  if (!mounted) return null;
  return (
    <InquiryDialog
      form={form}
      t={t}
      locale={locale}
      email={email}
      ask={ask}
      onClose={() => setAsk(null)}
      returnFocus={() => opener.current?.focus()}
    />
  );
}

"use client";

import { useMemo } from "react";
import { Dialog } from "@animate-ui/react/primitives/radix-ui";
import type { Dictionary } from "@/lib/i18n";
import type { PublicForm } from "@/lib/forms";
import { pickL } from "@arapoush/schema";
import OpexForm from "./OpexForm";
import type { InquiryAsk } from "./InquiryLauncher";
import styles from "./InquiryDialog.module.css";

type Props = { form: PublicForm; t: Dictionary["forms"]; locale: string; email: string; ask: InquiryAsk | null; onClose: () => void; returnFocus: () => void };

/**
 * The request form (OPEX `request`: department, name, company, phone, email, reply method, message)
 * in a dialog. A submission becomes a ticket for the department's team; when OPEX cannot take it,
 * the visitor's email app opens with what they wrote.
 */
export default function InquiryDialog({ form, t, locale, email, ask, onClose, returnFocus }: Props) {
  const open = !!ask;
  // Another form (a button chose it): its own title and intro instead of the request form's.
  const other = !!ask?.form;
  const title = other ? pickL(form.title, locale) || t.inquiryTitle : t.inquiryTitle;
  const lead = other ? pickL(form.intro, locale) : t.inquiryLead;
  const initial = useMemo(() => (ask?.department ? { department: ask.department } : undefined), [ask]);
  const context = useMemo(() => (ask?.subject ? { subject: ask.subject } : undefined), [ask]);
  const page = typeof window === "undefined" ? `/${locale}` : window.location.pathname;
  const fallback = (values: Record<string, unknown>) => {
    const body = Object.entries(values)
      .filter(([, v]) => typeof v === "string" && v)
      .map(([k, v]) => `${k}: ${v}`)
      .join("\n");
    window.location.href = `mailto:${email}?subject=${encodeURIComponent(ask?.subject || title)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          className={styles.content}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            returnFocus();
          }}
        >
          <div className={styles.head}>
            <div>
              <Dialog.Title className={styles.title}>{title}</Dialog.Title>
              {lead ? <Dialog.Description className={styles.lead}>{lead}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
            </div>
            <Dialog.Close className={styles.close} aria-label={t.close}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </Dialog.Close>
          </div>
          <div className={styles.body}>
            {open && <OpexForm key={form.slug} form={form} t={t} locale={locale} page={page} headingLevel={2} initial={initial} context={context} onFallback={fallback} />}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

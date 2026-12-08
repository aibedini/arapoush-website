"use client";

import { useApi, can, useMe } from "@/lib/hooks";
import { ErrorNote, Loading, PageHead } from "@/components/ui";
import AiCredit, { type Credit } from "@/components/AiCredit";
import ModuleList, { type License } from "@/components/ModuleList";

/** Modules this install is licensed for, and the AI credit (both are changed only on the server). */
export default function LicensePage() {
  const me = useMe();
  const lic = useApi<License>("/v1/manage/license");
  const credit = useApi<Credit>(can(me, "dashboard.read") ? "/v1/manage/ai/credit" : null);
  return (
    <>
      <PageHead title="ماژول‌ها و اعتبار" sub="بخش‌هایی که در اشتراک شما فعال است و موجودی اعتبار هوش مصنوعی" />
      <ErrorNote error={lic.error ?? credit.error} />
      {lic.loading && !lic.data ? <Loading rows={6} /> : lic.data && <ModuleList data={lic.data} />}
      {credit.data && <AiCredit data={credit.data} full />}
    </>
  );
}

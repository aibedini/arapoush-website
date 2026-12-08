"use client";

import { ErrorNote, Loading, PageHead } from "@/components/ui";
import { ReleaseHistory, type Release } from "@/components/ReleaseHistory";
import { can, useApi, useMe } from "@/lib/hooks";

/**
 * Release notes (packages/schema/releases.json), served by the API to operators with
 * `releases.read` (super admins, or anyone given it): every merge into main adds one version.
 */
export default function ChangesPage() {
  const me = useMe();
  const allowed = can(me, "releases.read");
  const res = useApi<{ current: string; releases: Release[] }>(me && allowed ? "/v1/manage/releases" : null);
  const head = <PageHead title="تاریخچهٔ تغییرات" sub={res.data ? `نسخهٔ فعلی ${res.data.current} — هر انتشار روی سرور نسخه را یک واحد بالا می‌برد.` : "نسخه‌ها و تغییرات سامانه، بر اساس تاریخ."} />;
  if (!me) return <Loading rows={6} />;
  if (!allowed || res.error?.status === 403)
    return (
      <>
        {head}
        <p className="note warn" role="status">
          دیدن تاریخچهٔ تغییرات به دسترسی «دیدن تاریخچهٔ نسخه‌ها و تغییرات سامانه» نیاز دارد. مدیر کل می‌تواند آن را در «کاربران و دسترسی‌ها» به شما بدهد.
        </p>
      </>
    );
  return (
    <>
      {head}
      {res.error ? <ErrorNote error={res.error} /> : res.data ? <ReleaseHistory releases={res.data.releases} /> : <Loading rows={6} />}
    </>
  );
}

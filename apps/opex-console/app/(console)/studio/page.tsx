"use client";

import { useEffect, useState } from "react";
import { EffStageStudio } from "@/components/studio/EffStageStudio";
import { PartsLibrary } from "@/components/studio/PartsLibrary";
import { PageHead } from "@/components/ui";

const TABS = { parts: "قطعه‌ها", eff: "صحنهٔ تیوب قرص جوشان" } as const;
type Tab = keyof typeof TABS;

/**
 * 3D studio (S2): factory models of every product line, previewed, mounted and approved; and the
 * effervescent page's stage (E6): the glass, the tube and the tablets sized beside the live page.
 */
export default function StudioPage() {
  const [tab, setTab] = useState<Tab>("parts");
  // The tab lives in the address (?tab=eff), so a link can open the stage directly.
  useEffect(() => {
    const t = new URLSearchParams(location.search).get("tab");
    if (t === "eff") setTab("eff");
  }, []);
  const pick = (t: Tab) => {
    setTab(t);
    const u = new URL(location.href);
    if (t === "parts") u.searchParams.delete("tab");
    else u.searchParams.set("tab", t);
    history.replaceState(null, "", u);
  };
  return (
    <>
      <PageHead title="استودیو سه‌بعدی" sub="بدنه‌ها و درب‌های هر لاین محصول از فایل STEP: پیش‌نمایش، اتصال به هم و تأیید برای سایت؛ و اندازهٔ لیوان، تیوب و قرص‌های صحنهٔ قرص جوشان" />
      <div className="tabs" role="tablist" aria-label="بخش‌های استودیو">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <button key={k} type="button" role="tab" id={`studio-tab-${k}`} aria-selected={tab === k} aria-controls={`studio-panel-${k}`} onClick={() => pick(k)}>
            {TABS[k]}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`studio-panel-${tab}`} aria-labelledby={`studio-tab-${tab}`}>
        {tab === "parts" ? <PartsLibrary /> : <EffStageStudio />}
      </div>
    </>
  );
}

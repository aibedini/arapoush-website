"use client";

import { useId, useRef, useState } from "react";
import styles from "./Block.module.css";

/**
 * Tabs block (phase 5): the tab list and its panels. Arrow keys move between tabs (RTL-aware), Home
 * and End jump to the ends. Every panel is in the HTML (search engines and AI crawlers read all of
 * them); only the chosen one shows.
 */
export default function BlockTabs({ tabs, dir }: { tabs: { title: string; body: string }[]; dir: "rtl" | "ltr" }) {
  const [on, setOn] = useState(0);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const go = (i: number) => {
    const n = (i + tabs.length) % tabs.length;
    setOn(n);
    refs.current[n]?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    const next = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const prev = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    if (e.key === next) go(on + 1);
    else if (e.key === prev) go(on - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(tabs.length - 1);
    else return;
    e.preventDefault();
  };
  return (
    <div className={styles.tabs}>
      <div role="tablist" className={styles.tabList} onKeyDown={onKey}>
        {tabs.map((t, i) => (
          <button
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-t${i}`}
            aria-controls={`${base}-p${i}`}
            aria-selected={on === i}
            tabIndex={on === i ? 0 : -1}
            className={styles.tab}
            onClick={() => setOn(i)}
          >
            {t.title}
          </button>
        ))}
      </div>
      {tabs.map((t, i) => (
        <div key={i} role="tabpanel" id={`${base}-p${i}`} aria-labelledby={`${base}-t${i}`} hidden={on !== i} className={styles.prose} tabIndex={0}>
          {t.body.split(/\n{2,}/).map((p, j) => (
            <p key={j}>{p}</p>
          ))}
        </div>
      ))}
    </div>
  );
}

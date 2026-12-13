"use client";

import { useEffect, useState } from "react";
import { Keyboard } from "@phosphor-icons/react";
import { Dialog } from "@/components/ui";

export type Shortcut = { keys: string[]; label: string };

/** True when a key press is meant for a text field, not for the editor. */
export const typing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");

/**
 * The editor's keyboard shortcuts: a «میان‌برها» button, and «?» anywhere outside a text field
 * opens the same list. Each editor passes its own shortcuts.
 */
export function ShortcutHelp({ title = "میان‌برهای صفحه‌کلید", shortcuts }: { title?: string; shortcuts: Shortcut[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "?" && !typing(e.target) && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  return (
    <>
      <button type="button" className="btn sm ghost" onClick={() => setOpen(true)} aria-label="میان‌برها" title="میان‌برها (?)">
        <Keyboard size={16} aria-hidden /> <span className="sr-only">میان‌برها</span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}>
        <table className="kbd-table">
          <tbody>
            {shortcuts.map((s) => (
              <tr key={s.label}>
                <td>{s.label}</td>
                <td dir="ltr">
                  {s.keys.map((k, i) => (
                    <span key={k}>
                      {i > 0 && " / "}
                      <kbd>{k}</kbd>
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Dialog>
    </>
  );
}

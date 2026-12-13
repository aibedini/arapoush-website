"use client";

import { useEffect, useRef } from "react";

export type MenuAction = "copy" | "paste" | "duplicate" | "front" | "back" | "lock" | "hide" | "delete";

/**
 * Right-click menu of a layer on the slider stage. Arrow keys move through the items, Enter picks,
 * Esc or a click elsewhere closes it. With several layers selected, copy, lock and delete act on all.
 */
export function LayerMenu({ x, y, locked, count, canEdit, onPick, onClose }: { x: number; y: number; locked: boolean; count: number; canEdit: boolean; onPick: (a: MenuAction) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLButtonElement>("button:not(:disabled)");
    first?.focus();
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  const many = count > 1 ? ` (${count})` : "";
  const items: [MenuAction, string, boolean][] = [
    ["copy", `کپی${many}`, false],
    ["paste", "چسباندن", !canEdit],
    ["duplicate", "رونوشت", !canEdit],
    ["front", "جلوتر از همه", !canEdit],
    ["back", "عقب‌تر از همه", !canEdit],
    ["lock", `${locked ? "باز کردن قفل" : "قفل کردن"}${many}`, !canEdit],
    ["hide", "پنهان در این دستگاه", !canEdit],
    ["delete", `حذف${many}`, !canEdit],
  ];
  const nav = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const list = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    list.at((i + (e.key === "ArrowDown" ? 1 : -1)) % list.length)?.focus();
  };
  return (
    <div ref={ref} className="ss-menu" role="menu" aria-label="کارهای لایه" style={{ left: Math.min(x, window.innerWidth - 220), top: Math.min(y, window.innerHeight - 320) }} onKeyDown={nav}>
      {items.map(([a, label, off]) => (
        <button key={a} type="button" role="menuitem" disabled={off} data-danger={a === "delete" || undefined} onClick={() => onPick(a)}>
          {label}
        </button>
      ))}
    </div>
  );
}

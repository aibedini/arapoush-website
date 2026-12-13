"use client";

import { describePath, OP_LABEL, short, type Change } from "@/lib/changes";
import { num } from "@/lib/fa";

/**
 * Field-level changes as a readable list: where (the field in Persian words), what kind of change,
 * and the old value struck out above the new one. Long lists show the first `limit` changes.
 */
export function ChangeList({ list, limit = 60 }: { list: Change[]; limit?: number }) {
  if (!list.length) return <p className="muted small">تفاوتی نیست.</p>;
  return (
    <>
      <ul className="change-list">
        {list.slice(0, limit).map((c, i) => (
          <li key={c.path + i}>
            <div className="change-where">
              <span className="badge" data-op={c.op}>
                {OP_LABEL[c.op] ?? c.op}
              </span>
              <span>{describePath(c.path)}</span>
            </div>
            {c.op !== "add" && <div className="diff-old">{short(c.old)}</div>}
            {c.op !== "remove" && <div className="diff-new">{short(c.new)}</div>}
          </li>
        ))}
      </ul>
      {list.length > limit && <p className="small muted">و {num(list.length - limit)} تغییر دیگر…</p>}
    </>
  );
}

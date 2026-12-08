"use client";

import { ago, num } from "@/lib/fa";

/** `GET /v1/manage/ai/credit`: the prepaid dollar credit for AI services. */
export type Credit = {
  enforced: boolean;
  balanceUsd: number;
  toppedUpUsd: number;
  spentUsd: number;
  monthSpentUsd: number;
  warnBelowUsd: number;
  state: "unlimited" | "ok" | "low" | "exhausted";
  byFeature: { feature: string; label: string; usd: number; calls: number }[];
  recent: { id: string; kind: "topup" | "usage" | "adjust"; usd: number; feature: string | null; model: string | null; inputTokens: number; outputTokens: number; images: number; note: string | null; at: string }[];
};

/** Dollars in Persian digits: cents for balances, more for tiny job costs. */
export const usd = (n: number, digits = 2) => `${new Intl.NumberFormat("fa-IR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)} دلار`;

const STATE: Record<Credit["state"], [string, "ok" | "warn" | "bad" | undefined]> = {
  unlimited: ["بدون سقف (فقط شمارش)", undefined],
  ok: ["کافی", "ok"],
  low: ["رو به پایان", "warn"],
  exhausted: ["تمام شده", "bad"],
};
const KIND: Record<Credit["recent"][number]["kind"], string> = { topup: "شارژ", usage: "مصرف", adjust: "اصلاح" };

/**
 * The AI credit: balance, a bar of what is left of the charges, this month's use by feature and,
 * with `full`, the latest entries. Only the vendor's server command adds credit, so there is no button.
 */
export default function AiCredit({ data, full }: { data: Credit; full?: boolean }) {
  const [label, tone] = STATE[data.state];
  const left = data.toppedUpUsd > 0 ? Math.max(0, Math.min(100, Math.round((data.balanceUsd / data.toppedUpUsd) * 100))) : 0;
  return (
    <section className="card" aria-labelledby="credit-h">
      <div className="card-head">
        <h2 id="credit-h">اعتبار هوش مصنوعی (API)</h2>
        <span className={`badge ${tone ?? ""}`}>{label}</span>
      </div>
      <div className="card-body stack">
        {data.enforced ? (
          <>
            <div>
              <div className="small muted">موجودی</div>
              <div style={{ fontWeight: 700, fontSize: "1.5rem" }}>{usd(data.balanceUsd)}</div>
            </div>
            <div className="ov-track" role="img" aria-label={`${num(left)}٪ از اعتبار شارژشده مانده است`}>
              <span className="ov-fill" data-tone={tone === "ok" ? "ok" : tone === "warn" ? "warn" : "bad"} style={{ inlineSize: `${left}%` }} />
            </div>
            {data.state === "exhausted" && (
              <p className="note bad" role="alert">
                اعتبار تمام شده و ابزارهای هوش مصنوعی (ترجمه، پیش‌نویس و تصویر مقاله) کار نمی‌کنند. برای شارژ با پشتیبانی تماس بگیرید.
              </p>
            )}
            {data.state === "low" && <p className="note warn">موجودی کمتر از {usd(data.warnBelowUsd, 0)} است؛ برای شارژ با پشتیبانی تماس بگیرید.</p>}
          </>
        ) : (
          <p className="muted small">سقف اعتبار روشن نیست؛ مصرف شمرده می‌شود ولی جلوی کاری گرفته نمی‌شود.</p>
        )}
        <dl className="ov-dl">
          <div>
            <dt>مصرف این ماه</dt>
            <dd>{usd(data.monthSpentUsd)}</dd>
          </div>
          <div>
            <dt>کل شارژ</dt>
            <dd>{usd(data.toppedUpUsd)}</dd>
          </div>
          <div>
            <dt>کل مصرف</dt>
            <dd>{usd(data.spentUsd)}</dd>
          </div>
        </dl>
        {data.byFeature.length > 0 && (
          <div className="table-wrap">
            <table>
              <caption className="small muted" style={{ textAlign: "start" }}>
                مصرف این ماه به تفکیک ابزار
              </caption>
              <thead>
                <tr>
                  <th>ابزار</th>
                  <th>دفعات</th>
                  <th>هزینه</th>
                </tr>
              </thead>
              <tbody>
                {data.byFeature.map((f) => (
                  <tr key={f.feature}>
                    <td>{f.label}</td>
                    <td>{num(f.calls)}</td>
                    <td>{usd(f.usd, 4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {full && data.recent.length > 0 && (
          <div className="table-wrap">
            <table>
              <caption className="small muted" style={{ textAlign: "start" }}>
                آخرین ردیف‌های حساب
              </caption>
              <thead>
                <tr>
                  <th>نوع</th>
                  <th>شرح</th>
                  <th>مبلغ</th>
                  <th>زمان</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((r) => (
                  <tr key={r.id}>
                    <td>{KIND[r.kind]}</td>
                    <td className="small">
                      {r.kind === "usage" ? (
                        <>
                          {data.byFeature.find((f) => f.feature === r.feature)?.label ?? r.feature ?? "—"} · <code>{r.model ?? "—"}</code> · {num(r.inputTokens + r.outputTokens)} توکن
                          {r.images > 0 && <> · {num(r.images)} تصویر</>}
                        </>
                      ) : (
                        (r.note ?? "—")
                      )}
                    </td>
                    <td dir="ltr" style={{ textAlign: "end" }}>
                      {usd(r.usd, r.kind === "usage" ? 4 : 2)}
                    </td>
                    <td className="muted small" title={r.at}>
                      {ago(r.at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

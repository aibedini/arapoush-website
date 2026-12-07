"use client";

import { useState } from "react";
import { BellRinging, EnvelopeSimple, PaperPlaneTilt, Plus, Trash, UsersThree } from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { useAction, useApi, useMe } from "@/lib/hooks";
import { ago, LOCALE_LABEL, num, PRIORITY } from "@/lib/fa";
import { type NotifyPrefs, type Person, type SavedReply, type Team } from "@/lib/tickets";
import { Dialog, ErrorNote, Loading, PageHead } from "@/components/ui";

const PRIOS = ["urgent", "high", "normal", "low"] as const;
const DEFAULT: Record<string, { first: number; resolve: number }> = { urgent: { first: 60, resolve: 480 }, high: { first: 240, resolve: 1440 }, normal: { first: 480, resolve: 4320 }, low: { first: 1440, resolve: 10080 } };
const hours = (m: number) => Math.round((m / 60) * 10) / 10;

/** Teams, members and availability, SLA targets, saved replies and the helpdesk mailbox. */
export default function Helpdesk() {
  const me = useMe()!;
  const teams = useApi<Team[]>("/v1/manage/teams");
  const people = useApi<Person[]>("/v1/manage/helpdesk/people");
  const replies = useApi<SavedReply[]>("/v1/manage/saved-replies");
  const mailbox = useApi<{ address: string; inbound: boolean; outbound: boolean; state: { last_poll_at: string | null; last_error: string | null } | null; outbox: Record<string, number> }>("/v1/manage/helpdesk/mailbox");
  const prefs = useApi<NotifyPrefs>("/v1/manage/me/prefs");
  const bots = useApi<Bots>("/v1/manage/helpdesk/bots");
  const [channelsOf, setChannelsOf] = useState<Person | null>(null);
  const act = useAction();
  const [newTeam, setNewTeam] = useState(false);
  const [edit, setEdit] = useState<SavedReply | "new" | null>(null);
  const admin = me.role === "super_admin";
  const lead = (t: Team) => admin || t.members.some((m) => m.id === me.id && m.role === "lead");

  return (
    <>
      <PageHead title="تیم‌ها و پاسخ‌های آماده" sub="چه کسی تیکت‌ها را می‌گیرد، تا کی باید پاسخ داد، و متن‌های پرتکرار.">
        {admin && (
          <button type="button" className="btn primary" onClick={() => setNewTeam(true)}>
            <Plus size={16} aria-hidden /> تیم تازه
          </button>
        )}
      </PageHead>
      <ErrorNote error={act.error ?? teams.error} />
      {act.done && (
        <div className="note ok" role="status">
          {act.done}
        </div>
      )}

      <div className="cols-2">
        <div className="stack">
          {!teams.data ? (
            <Loading />
          ) : (
            teams.data.map((t) => <TeamCard key={t.id} team={t} people={people.data ?? []} canEdit={lead(t)} admin={admin} meId={me.id} onChanged={teams.reload} act={act} onChannels={setChannelsOf} />)
          )}
        </div>

        <div className="stack">
          <MyNotifications prefs={prefs.data} reload={prefs.reload} bots={bots.data} />
          {admin && <BotsCard bots={bots.data} reload={bots.reload} />}

          <section className="card">
            <div className="card-head">
              <h2 className="row">
                <EnvelopeSimple size={18} aria-hidden /> صندوق ایمیل پشتیبانی
              </h2>
            </div>
            <div className="card-body stack small">
              {!mailbox.data ? (
                <Loading rows={2} />
              ) : (
                <>
                  <div className="mono">{mailbox.data.address}</div>
                  <div className="row">
                    <span className={`badge ${mailbox.data.outbound ? "ok" : "warn"}`}>{mailbox.data.outbound ? "ارسال فعال" : "ارسال تنظیم نشده (SMTP_URL)"}</span>
                    <span className={`badge ${mailbox.data.inbound ? "ok" : "warn"}`}>{mailbox.data.inbound ? "دریافت فعال" : "دریافت تنظیم نشده (IMAP_URL)"}</span>
                  </div>
                  {mailbox.data.state?.last_poll_at && <div className="muted">آخرین بررسی صندوق: {ago(mailbox.data.state.last_poll_at)}</div>}
                  {mailbox.data.state?.last_error && <div className="note bad">{mailbox.data.state.last_error}</div>}
                  <div className="muted">
                    صف ارسال: {num(mailbox.data.outbox.pending ?? 0)} در انتظار · {num(mailbox.data.outbox.sent ?? 0)} فرستاده · {num(mailbox.data.outbox.dead ?? 0)} ناموفق
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>پاسخ‌های آماده</h2>
              <button type="button" className="btn sm" onClick={() => setEdit("new")}>
                <Plus size={14} aria-hidden /> پاسخ تازه
              </button>
            </div>
            <div className="card-body">
              {!replies.data?.length ? (
                <p className="small muted">پاسخ آماده‌ای نیست. متن‌هایی را که زیاد می‌نویسید اینجا بگذارید؛ {"{name}"} و {"{number}"} خودکار پر می‌شوند.</p>
              ) : (
                <ul className="plain">
                  {replies.data.map((r) => (
                    <li key={r.id} className="row" style={{ justifyContent: "space-between" }}>
                      <button type="button" className="btn ghost sm" onClick={() => setEdit(r)}>
                        {r.title}
                      </button>
                      <span className="small muted">{r.team ? teams.data?.find((t) => t.id === r.team)?.name : "همه"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>

      {channelsOf && (
        <PersonChannels
          person={channelsOf}
          bots={bots.data}
          onClose={() => setChannelsOf(null)}
          onDone={() => (people.reload(), channelsOf.id === me.id && prefs.reload())}
        />
      )}
      <NewTeam open={newTeam} onClose={() => setNewTeam(false)} onDone={teams.reload} />
      {edit && <ReplyEditor reply={edit === "new" ? null : edit} teams={teams.data ?? []} onClose={() => setEdit(null)} onDone={replies.reload} />}
    </>
  );
}

function TeamCard({ team, people, canEdit, admin, meId, onChanged, act, onChannels }: { team: Team; people: Person[]; canEdit: boolean; admin: boolean; meId: string; onChanged: () => void; act: ReturnType<typeof useAction>; onChannels: (p: Person) => void }) {
  const [sla, setSla] = useState(() => Object.fromEntries(PRIOS.map((p) => [p, { ...DEFAULT[p]!, ...team.sla[p] }])));
  const [add, setAdd] = useState("");
  const members = team.members;
  const saveMembers = (list: { id: string; role: string }[]) => act.run(async () => (await api(`/v1/manage/teams/${team.id}/members`, { method: "PUT", body: list }), onChanged()), "اعضا ذخیره شد.");
  const mine = members.find((m) => m.id === meId);
  return (
    <section className="card" aria-labelledby={`team-${team.id}`}>
      <div className="card-head">
        <div>
          <h2 id={`team-${team.id}`} className="row">
            <UsersThree size={18} aria-hidden /> {team.name} <span className="mono small muted">{team.key}</span>
          </h2>
          <p className="small muted">{num(team.open)} تیکت باز</p>
        </div>
        <div className="row">
          {mine && (
            <label className="check small">
              <input type="checkbox" checked={mine.available} onChange={(e) => act.run(async () => (await api("/v1/manage/me/availability", { body: { team: team.id, available: e.target.checked } }), onChanged()))} />
              من در دسترسم
            </label>
          )}
          {canEdit && (
            <label className="check small">
              <input type="checkbox" checked={team.auto_assign} onChange={(e) => act.run(async () => (await api(`/v1/manage/teams/${team.id}`, { method: "PATCH", body: { auto_assign: e.target.checked } }), onChanged()))} />
              تعیین خودکار مسئول
            </label>
          )}
          {admin && (
            <button type="button" className="btn sm danger icon-btn" aria-label={`حذف تیم ${team.name}`} onClick={() => confirm(`تیم «${team.name}» حذف شود؟ تیکت‌هایش بدون تیم می‌شوند.`) && act.run(async () => (await api(`/v1/manage/teams/${team.id}`, { method: "DELETE" }), onChanged()))}>
              <Trash size={16} aria-hidden />
            </button>
          )}
        </div>
      </div>
      <div className="card-body stack">
        <table>
          <thead>
            <tr>
              <th>عضو</th>
              <th>نقش</th>
              <th>در دسترس</th>
              <th>اعلان</th>
              {canEdit && <th className="sr-only">کارها</th>}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>{m.name}</td>
                <td>
                  {canEdit ? (
                    <select aria-label={`نقش ${m.name}`} value={m.role} onChange={(e) => saveMembers(members.map((x) => ({ id: x.id, role: x.id === m.id ? e.target.value : x.role })))}>
                      <option value="agent">کارشناس</option>
                      <option value="lead">سرپرست</option>
                    </select>
                  ) : m.role === "lead" ? (
                    "سرپرست"
                  ) : (
                    "کارشناس"
                  )}
                </td>
                <td>{m.available ? <span className="badge ok">بله</span> : <span className="badge">خیر</span>}</td>
                <td>
                  <ChannelBadges
                    person={people.find((p) => p.id === m.id)}
                    onEdit={admin ? () => { const p = people.find((x) => x.id === m.id); if (p) onChannels(p); } : undefined}
                    name={m.name}
                  />
                </td>
                {canEdit && (
                  <td>
                    <button type="button" className="btn sm ghost" onClick={() => saveMembers(members.filter((x) => x.id !== m.id).map((x) => ({ id: x.id, role: x.role })))}>
                      برداشتن
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {canEdit && (
          <div className="row">
            <select aria-label="افزودن عضو" value={add} onChange={(e) => setAdd(e.target.value)}>
              <option value="">افزودن همکار…</option>
              {people.filter((p) => !members.some((m) => m.id === p.id)).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn sm" disabled={!add} onClick={() => (saveMembers([...members.map((x) => ({ id: x.id, role: x.role })), { id: add, role: "agent" }]), setAdd(""))}>
              افزودن
            </button>
          </div>
        )}
        <details>
          <summary>مهلت پاسخ (SLA)</summary>
          <table style={{ marginBlockStart: 8 }}>
            <thead>
              <tr>
                <th>اولویت</th>
                <th>اولین پاسخ (ساعت)</th>
                <th>حل (ساعت)</th>
              </tr>
            </thead>
            <tbody>
              {PRIOS.map((p) => (
                <tr key={p}>
                  <td>{PRIORITY[p]![0]}</td>
                  {(["first", "resolve"] as const).map((k) => (
                    <td key={k}>
                      <input
                        type="number"
                        min={0.1}
                        step={0.5}
                        aria-label={`${PRIORITY[p]![0]} ${k === "first" ? "اولین پاسخ" : "حل"}`}
                        disabled={!canEdit}
                        value={hours(sla[p]![k])}
                        onChange={(e) => setSla({ ...sla, [p]: { ...sla[p]!, [k]: Math.max(5, Math.round(Number(e.target.value) * 60)) } })}
                        style={{ inlineSize: 100 }}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {canEdit && (
            <button type="button" className="btn sm primary" style={{ marginBlockStart: 8 }} onClick={() => act.run(async () => (await api(`/v1/manage/teams/${team.id}`, { method: "PATCH", body: { sla } }), onChanged()), "مهلت‌ها ذخیره شد.")}>
              ذخیرهٔ مهلت‌ها
            </button>
          )}
        </details>
      </div>
    </section>
  );
}

function NewTeam({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const act = useAction();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="تیم تازه"
      footer={
        <button type="button" className="btn primary" disabled={!name || !/^[a-z][a-z0-9-]{1,39}$/.test(key) || act.busy} onClick={() => act.run(async () => (await api("/v1/manage/teams", { body: { name, key } }), onDone(), onClose()))}>
          ساخت
        </button>
      }
    >
      <label className="f">
        <span>نام</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="پشتیبانی فنی" />
      </label>
      <label className="f">
        <span>کلید (انگلیسی، برای قواعد فرم)</span>
        <input dir="ltr" value={key} onChange={(e) => setKey(e.target.value.toLowerCase())} placeholder="support" />
      </label>
      <ErrorNote error={act.error} />
    </Dialog>
  );
}

function ReplyEditor({ reply, teams, onClose, onDone }: { reply: SavedReply | null; teams: Team[]; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState(reply?.title ?? "");
  const [team, setTeam] = useState(reply?.team ?? "");
  const [body, setBody] = useState(reply?.body ?? {});
  const act = useAction();
  const save = () => act.run(async () => (await api(reply ? `/v1/manage/saved-replies/${reply.id}` : "/v1/manage/saved-replies", { method: reply ? "PUT" : "POST", body: { title, team: team || null, body } }), onDone(), onClose()));
  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={reply ? "ویرایش پاسخ آماده" : "پاسخ آمادهٔ تازه"}
      footer={
        <>
          {reply && (
            <button type="button" className="btn danger" style={{ marginInlineEnd: "auto" }} onClick={() => act.run(async () => (await api(`/v1/manage/saved-replies/${reply.id}`, { method: "DELETE" }), onDone(), onClose()))}>
              حذف
            </button>
          )}
          <button type="button" className="btn primary" disabled={!title.trim() || act.busy} onClick={save}>
            ذخیره
          </button>
        </>
      }
    >
      <div className="filters">
        <label className="f">
          <span>عنوان</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="f">
          <span>تیم</span>
          <select value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="">همهٔ تیم‌ها</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {(["fa", "en", "tr"] as const).map((l) => (
        <label key={l} className="f">
          <span>{LOCALE_LABEL[l]}</span>
          <textarea dir={l === "fa" ? "rtl" : "ltr"} rows={4} value={body[l] ?? ""} onChange={(e) => setBody({ ...body, [l]: e.target.value })} />
        </label>
      ))}
      <p className="small muted">پاسخ به زبان مشتری درج می‌شود. {"{name}"} نام مشتری و {"{number}"} شمارهٔ تیکت است.</p>
      <ErrorNote error={act.error} />
    </Dialog>
  );
}

type Bots = { bots: { channel: "telegram" | "bale"; configured: boolean; botName: string | null; updatedAt: string | null }[]; outbox: Record<string, number>; lastError: string | null };
const CHANNEL = { telegram: "تلگرام", bale: "بله" } as const;
const PREF = { telegram: "telegramChatId", bale: "baleChatId" } as const;
const CHAT_ID = /^(-?\d{1,20}|@[A-Za-z0-9_]{5,32})$/;

/** Who hears about a member's tickets, and where. */
function ChannelBadges({ person, onEdit, name }: { person?: Person; onEdit?: () => void; name: string }) {
  const n = person?.notify;
  const on = [n?.emailNotifications !== false && "ایمیل", n?.telegramChatId && "تلگرام", n?.baleChatId && "بله"].filter(Boolean) as string[];
  return (
    <span className="row" style={{ gap: 4, flexWrap: "wrap" }}>
      {on.length ? on.map((x) => <span key={x} className="badge ok">{x}</span>) : <span className="badge">فقط کنسول</span>}
      {onEdit && (
        <button type="button" className="btn sm ghost" onClick={onEdit} aria-label={`کانال‌های اعلان ${name}`}>
          تنظیم
        </button>
      )}
    </span>
  );
}

/** Your own channels: email, and a chat id per messenger (with a test message). */
function MyNotifications({ prefs, reload, bots }: { prefs: NotifyPrefs | null | undefined; reload: () => void; bots: Bots | null | undefined }) {
  const act = useAction();
  return (
    <section className="card">
      <div className="card-head">
        <h2 className="row">
          <BellRinging size={18} aria-hidden /> اعلان‌های من
        </h2>
      </div>
      <div className="card-body stack">
        <p className="small muted">تیکت تازهٔ تیم‌های شما (و ارجاع، پاسخ مشتری و گذشتن مهلت) در کنسول و هر کانالی که اینجا روشن است به شما خبر داده می‌شود. پیام‌ها فقط شمارهٔ تیکت، تیم و پیوند کنسول را دارند، نه اطلاعات مشتری.</p>
        <label className="check">
          <input type="checkbox" checked={prefs?.emailNotifications !== false} onChange={(e) => act.run(async () => (await api("/v1/manage/me/prefs", { method: "PUT", body: { emailNotifications: e.target.checked } }), reload()))} />
          اعلان‌ها به ایمیل من هم فرستاده شود
        </label>
        {(["telegram", "bale"] as const).map((ch) => (
          <ChatIdField key={ch} channel={ch} value={prefs?.[PREF[ch]] ?? ""} bot={bots?.bots.find((b) => b.channel === ch)} save={(v) => act.run(async () => (await api("/v1/manage/me/prefs", { method: "PUT", body: { [PREF[ch]]: v } }), reload()), "ذخیره شد.")} test={() => act.run(async () => void (await api("/v1/manage/me/prefs/test", { body: { channel: ch } })), `پیام آزمایشی به ${CHANNEL[ch]} فرستاده شد.`)} busy={act.busy} />
        ))}
        <ErrorNote error={act.error} />
        {act.done && (
          <div className="note ok" role="status">
            {act.done}
          </div>
        )}
      </div>
    </section>
  );
}

function ChatIdField({ channel, value, bot, save, test, busy }: { channel: "telegram" | "bale"; value: string; bot?: Bots["bots"][number]; save: (v: string | null) => void; test?: () => void; busy: boolean }) {
  const [v, setV] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setV(value);
  }
  const ok = !v.trim() || CHAT_ID.test(v.trim());
  return (
    <div className="stack" style={{ gap: 4 }}>
      <label className="f">
        <span>
          شناسهٔ گفتگو در {CHANNEL[channel]} {bot?.botName && <span className="muted small" dir="ltr">({bot.botName})</span>}
        </span>
        <div className="row" style={{ gap: 6 }}>
          <input dir="ltr" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} placeholder="123456789" aria-invalid={!ok || undefined} style={{ inlineSize: 180 }} />
          <button type="button" className="btn sm" disabled={!ok || busy || v.trim() === value} onClick={() => save(v.trim() || null)}>
            ذخیره
          </button>
          {test && (
            <button type="button" className="btn sm ghost" disabled={!value || !bot?.configured || busy} onClick={test}>
              <PaperPlaneTilt size={14} aria-hidden /> پیام آزمایشی
            </button>
          )}
        </div>
      </label>
      {!bot?.configured ? (
        <span className="small muted">ربات {CHANNEL[channel]} هنوز تنظیم نشده (مدیر کل: کارت «ربات‌های اعلان»).</span>
      ) : (
        <span className="small muted">
          به {bot.botName ?? "ربات"} در {CHANNEL[channel]} یک پیام (مثلاً /start) بدهید؛ مدیر کل شناسهٔ شما را در فهرست «گفتگوهای اخیر» می‌بیند. خالی بگذارید تا خاموش شود.
        </span>
      )}
      {!ok && <span className="small" style={{ color: "var(--bad, #c0392b)" }}>فقط عدد (برای گروه با منفی) یا ‎@نام‌کانال</span>}
    </div>
  );
}

/** Super admin: one bot per messenger (token checked with the messenger), and the send queue. */
function BotsCard({ bots, reload }: { bots: Bots | null | undefined; reload: () => void }) {
  const act = useAction();
  const [token, setToken] = useState<Record<string, string>>({});
  const [chats, setChats] = useState<Record<string, { id: string; name: string; username: string | null; type: string }[]>>({});
  return (
    <section className="card">
      <div className="card-head">
        <h2 className="row">
          <PaperPlaneTilt size={18} aria-hidden /> ربات‌های اعلان (تلگرام و بله)
        </h2>
      </div>
      <div className="card-body stack small">
        <p className="muted">در تلگرام از ‎@BotFather و در بله از «بازوی بات‌فادر» یک ربات بسازید و توکنش را اینجا بگذارید. هر همکار باید یک بار به ربات پیام بدهد تا شناسه‌اش در «گفتگوهای اخیر» بیاید.</p>
        {!bots ? (
          <Loading rows={2} />
        ) : (
          bots.bots.map((b) => (
            <div key={b.channel} className="stack" style={{ gap: 6 }}>
              <div className="row">
                <strong>{CHANNEL[b.channel]}</strong>
                <span className={`badge ${b.configured ? "ok" : "warn"}`}>{b.configured ? `فعال ${b.botName ?? ""}` : "تنظیم نشده"}</span>
                {b.updatedAt && <span className="muted">{ago(b.updatedAt)}</span>}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <input dir="ltr" type="password" autoComplete="off" aria-label={`توکن ربات ${CHANNEL[b.channel]}`} placeholder="123456:ABC…" value={token[b.channel] ?? ""} onChange={(e) => setToken({ ...token, [b.channel]: e.target.value })} style={{ inlineSize: 240 }} />
                <button type="button" className="btn sm primary" disabled={!token[b.channel]?.trim() || act.busy} onClick={() => act.run(async () => (await api(`/v1/manage/helpdesk/bots/${b.channel}`, { method: "PUT", body: { token: token[b.channel]!.trim() } }), setToken({ ...token, [b.channel]: "" }), reload()), "ربات ذخیره شد.")}>
                  ذخیرهٔ توکن
                </button>
                {b.configured && (
                  <>
                    <button type="button" className="btn sm" disabled={act.busy} onClick={() => act.run(async () => setChats({ ...chats, [b.channel]: await api(`/v1/manage/helpdesk/bots/${b.channel}/chats`) }))}>
                      گفتگوهای اخیر
                    </button>
                    <button type="button" className="btn sm ghost danger" disabled={act.busy} onClick={() => confirm(`ربات ${CHANNEL[b.channel]} برداشته شود؟`) && act.run(async () => (await api(`/v1/manage/helpdesk/bots/${b.channel}`, { method: "PUT", body: { token: null } }), reload()))}>
                      برداشتن
                    </button>
                  </>
                )}
              </div>
              {chats[b.channel] && (
                chats[b.channel]!.length ? (
                  <ul className="plain">
                    {chats[b.channel]!.map((c) => (
                      <li key={c.id}>
                        {c.name} {c.username && <span dir="ltr">@{c.username}</span>} · <span className="mono" dir="ltr">{c.id}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="muted">هنوز کسی به ربات پیام نداده است.</span>
                )
              )}
            </div>
          ))
        )}
        {bots && (
          <div className="muted">
            صف پیام‌ها: {num(bots.outbox.pending ?? 0)} در انتظار · {num(bots.outbox.sent ?? 0)} فرستاده · {num(bots.outbox.dead ?? 0)} ناموفق
          </div>
        )}
        {bots?.lastError && <div className="note bad" dir="auto">{bots.lastError}</div>}
        <ErrorNote error={act.error} />
        {act.done && (
          <div className="note ok" role="status">
            {act.done}
          </div>
        )}
      </div>
    </section>
  );
}

/** Super admin sets a colleague's channels. */
function PersonChannels({ person, bots, onClose, onDone }: { person: Person; bots: Bots | null | undefined; onClose: () => void; onDone: () => void }) {
  const act = useAction();
  const n = person.notify ?? {};
  const [email, setEmail] = useState(n.emailNotifications !== false);
  const [ids, setIds] = useState({ telegram: n.telegramChatId ?? "", bale: n.baleChatId ?? "" });
  const valid = (["telegram", "bale"] as const).every((c) => !ids[c].trim() || CHAT_ID.test(ids[c].trim()));
  return (
    <Dialog
      open
      onClose={onClose}
      title={`کانال‌های اعلان ${person.name}`}
      footer={
        <button
          type="button"
          className="btn primary"
          disabled={!valid || act.busy}
          onClick={() => act.run(async () => (await api(`/v1/manage/helpdesk/people/${person.id}/prefs`, { method: "PUT", body: { emailNotifications: email, telegramChatId: ids.telegram.trim() || null, baleChatId: ids.bale.trim() || null } }), onDone(), onClose()))}
        >
          ذخیره
        </button>
      }
    >
      <label className="check">
        <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} />
        ایمیل
      </label>
      {(["telegram", "bale"] as const).map((ch) => (
        <label key={ch} className="f">
          <span>
            شناسهٔ گفتگو در {CHANNEL[ch]} {!bots?.bots.find((b) => b.channel === ch)?.configured && <span className="muted small">(ربات تنظیم نشده)</span>}
          </span>
          <input dir="ltr" value={ids[ch]} onChange={(e) => setIds({ ...ids, [ch]: e.target.value })} placeholder="123456789" aria-invalid={(!!ids[ch].trim() && !CHAT_ID.test(ids[ch].trim())) || undefined} />
        </label>
      ))}
      <p className="small muted">شناسه را از «گفتگوهای اخیر» در کارت ربات‌ها بردارید (همکار باید اول به ربات پیام داده باشد). خالی یعنی خاموش.</p>
      <ErrorNote error={act.error} />
    </Dialog>
  );
}

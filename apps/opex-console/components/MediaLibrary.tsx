"use client";

import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { can, canWrite, useAction, useApi, useMe } from "@/lib/hooks";
import { ago, bytes, num } from "@/lib/fa";
import { ErrorNote, Loading } from "./ui";
import { assetUrl, COMPRESS, EXT, editable, MediaSrc, type Asset, type Compress } from "./media/asset";
import { MediaEditor, type EditResult } from "./media/MediaEditor";

export { assetPreview, assetUrl, COMPRESS, MediaSrc, type Asset } from "./media/asset";

const COMPRESS_KEY = "opex:compress";

/**
 * Browse, search and upload media, in a masonry grid where every tile keeps its image's shape.
 * With `onPick`, a tile's image is a button that chooses the asset. `kinds` filters by mime prefix.
 * Raster images open an editor (crop, rotate, flip, rename) that saves a new copy; in a picker the
 * copy is picked straight away.
 */
/** Shortest-column masonry: tiles keep their image's shape, newest first along the top row. */
function Masonry({ items, render }: { items: Asset[]; render: (a: Asset) => React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(3);
  // Measured before paint, so tiles don't jump (and remount) into a new column count.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setCols(Math.max(2, Math.floor((el.clientWidth + 12) / (180 + 12))));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const columns: Asset[][] = Array.from({ length: cols }, () => []);
  const heights = new Array<number>(cols).fill(0);
  for (const a of items) {
    // Height per unit of width: the image (capped like the CSS) plus the caption.
    const shape = a.width && a.height ? Math.min(1.6, Math.max(0.3, a.height / a.width)) : 0.75;
    const i = heights.indexOf(Math.min(...heights));
    columns[i]!.push(a);
    heights[i]! += shape + 0.35;
  }
  return (
    <div className="media-grid" ref={ref} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {columns.map((c, i) => (
        <div className="media-col" key={i}>
          {c.map(render)}
        </div>
      ))}
    </div>
  );
}

function Preview({ a }: { a: Asset }) {
  const src = useContext(MediaSrc);
  if (a.mime.startsWith("image/")) return <img src={src(a)} alt="" loading="lazy" decoding="async" width={a.width ?? undefined} height={a.height ?? undefined} />;
  if (a.mime.startsWith("video/")) return <video src={src(a)} muted playsInline preload="metadata" aria-hidden="true" />;
  return <div className="mt-file">{a.mime.startsWith("font/") ? `Aa · ${EXT[a.mime]?.toUpperCase()}` : (EXT[a.mime] ?? "file").toUpperCase()}</div>;
}

/** One library item: pick (in a picker), edit and copy its address. */
function Tile({ a, onPick, onEdit }: { a: Asset; onPick?: (a: Asset) => void; onEdit?: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(assetUrl(a));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };
  return (
    <div className="media-tile">
      {onPick ? (
        <button type="button" className="mt-media" onClick={() => onPick(a)} aria-label={`انتخاب ${a.original_name}`}>
          <Preview a={a} />
        </button>
      ) : (
        <div className="mt-media">
          <Preview a={a} />
        </div>
      )}
      <div className="mt-tools">
        {onEdit && (
          <button type="button" className="btn sm" onClick={onEdit} aria-label={`ویرایش و برش ${a.original_name}`}>
            ویرایش و برش
          </button>
        )}
        <button type="button" className="btn sm" onClick={copy} aria-label={`کپی نشانی ${a.original_name}`}>
          {copied ? "کپی شد" : "کپی نشانی"}
        </button>
      </div>
      <div className="meta">
        <span title={a.original_name}>{a.original_name}</span>
        <span className="muted">
          {a.width ? `${num(a.width)}×${num(a.height)} · ` : ""}
          {bytes(a.bytes)} · {ago(a.created_at)}
        </span>
        <span>{a.public ? <span className="badge ok">منتشرشده</span> : <span className="badge">خصوصی</span>}</span>
      </div>
    </div>
  );
}

export function MediaLibrary({ onPick, accept = "image/*,.svg,.pdf,.mp4,.webm,.woff2,.woff,.ttf,.otf", kinds }: { onPick?: (a: Asset) => void; accept?: string; kinds?: string[] }) {
  const me = useMe();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const { data, error, loading, reload } = useApi<Asset[]>(`/v1/manage/media${query ? `?q=${encodeURIComponent(query)}` : ""}`);
  const up = useAction();
  const file = useRef<HTMLInputElement>(null);
  const [compress, setCompressState] = useState<Compress>(() => {
    try {
      const v = localStorage.getItem(COMPRESS_KEY);
      if (COMPRESS.some(([k]) => k === v)) return v as Compress;
    } catch {}
    return "original";
  });
  const setCompress = (v: Compress) => {
    setCompressState(v);
    try {
      localStorage.setItem(COMPRESS_KEY, v);
    } catch {}
  };

  const mayEdit = can(me, "media.upload");
  const [editing, setEditing] = useState<Asset | null>(null);
  // Pages after the first 60 (`cursor` = the last id shown).
  const [extra, setExtra] = useState<Asset[]>([]);
  const [last, setLast] = useState<Asset[] | null>(null);
  const page = useAction();
  useEffect(() => {
    setExtra([]);
    setLast(null);
  }, [data]);
  const all = [...(data ?? []), ...extra];
  const shown = all.filter((a) => !kinds || kinds.some((k) => a.mime.startsWith(k)));
  const more = (last ?? data)?.length === 60;
  const loadMore = async () => {
    const after = all[all.length - 1]?.id;
    if (!after) return;
    const next = await page.run(() => api<Asset[]>(`/v1/manage/media?${new URLSearchParams({ ...(query ? { q: query } : {}), cursor: after })}`));
    if (next) {
      setExtra((x) => [...x, ...next]);
      setLast(next);
    }
  };
  const saved = (r: EditResult) => {
    setEditing(null);
    const name = r.original_name || editing?.original_name || r.id;
    up.setDone(`کپی ویرایش‌شده «${name}» ذخیره شد${r.width ? ` (${num(r.width)}×${num(r.height)})` : ""}.`);
    if (onPick) onPick({ ...r, original_name: name, public: false, created_at: new Date().toISOString(), uploaded_by: null, scan: r.scan ?? null });
    reload();
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const f of Array.from(files)) {
      const form = new FormData();
      form.append("file", f, f.name);
      const a = await up.run(() => api<Asset & { url: string }>(`/v1/manage/media?compress=${compress}`, { form }));
      if (!a) break;
      up.setDone(`«${f.name}» بارگذاری شد${a.mime.startsWith("image/") && a.mime !== "image/svg+xml" ? ` (${bytes(f.size)} ← ${bytes(a.bytes)})` : ""}.`);
      if (onPick && files.length === 1) onPick({ ...a, original_name: f.name, public: false, created_at: new Date().toISOString(), uploaded_by: null, scan: a.scan ?? null });
    }
    if (file.current) file.current.value = "";
    reload();
  };

  return (
    <div className="stack">
      <div className="row">
        <form
          className="row"
          style={{ flex: "1 1 260px" }}
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(q.trim());
          }}
        >
          <label className="sr-only" htmlFor="media-q">
            جست‌وجو در نام فایل
          </label>
          <input id="media-q" type="search" placeholder="جست‌وجو در نام فایل" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1 }} />
          <button className="btn">جست‌وجو</button>
        </form>
        {canWrite(me) && (
          <>
            <label className="sr-only" htmlFor="media-compress">
              فشرده‌سازی تصویر هنگام بارگذاری
            </label>
            <select id="media-compress" value={compress} onChange={(e) => setCompress(e.target.value as Compress)} style={{ inlineSize: "auto" }} title="فشرده‌سازی تصویر هنگام بارگذاری">
              {COMPRESS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            <input ref={file} id="media-file" type="file" aria-label="انتخاب فایل برای بارگذاری" tabIndex={-1} accept={accept} multiple className="sr-only" onChange={(e) => upload(e.target.files)} />
            <button type="button" className="btn primary" disabled={up.busy} onClick={() => file.current?.click()}>
              {up.busy ? "در حال بارگذاری…" : "بارگذاری فایل"}
            </button>
          </>
        )}
      </div>
      <p className="small muted">
        فرادادهٔ تصویرها (EXIF، موقعیت) همیشه پاک می‌شود. «بدون فشرده‌سازی» فرمت و کیفیت اصل را نگه می‌دارد (شفافیت PNG هم می‌ماند)؛ سایت خودش برای هر دستگاه اندازهٔ مناسب را می‌سازد. ویدیو (MP4، WebM تا ۲۵ مگابایت) و فونت (WOFF2، WOFF، TTF، OTF) همان‌طور که هستند ذخیره می‌شوند. SVG و PDF دارای اسکریپت پذیرفته نمی‌شوند. فایل‌ها تا انتشار محتوایی که از آن‌ها استفاده می‌کند خصوصی می‌مانند.
      </p>
      <ErrorNote error={up.error ?? error} />
      {up.done && (
        <div className="note ok" role="status">
          {up.done}
        </div>
      )}
      {loading && !data ? (
        <Loading />
      ) : shown.length === 0 ? (
        <div className="empty">{query ? "فایلی با این نام پیدا نشد." : "هنوز فایلی بارگذاری نشده است."}</div>
      ) : (
        <Masonry items={shown} render={(a) => <Tile key={a.id} a={a} onPick={onPick} onEdit={mayEdit && editable(a) ? () => setEditing(a) : undefined} />} />
      )}
      {more && (
        <button type="button" className="btn" style={{ justifySelf: "center" }} disabled={page.busy} onClick={loadMore}>
          {page.busy ? "در حال بارگذاری…" : "فایل‌های بیشتر"}
        </button>
      )}
      {editing && (
        <MediaEditor
          asset={editing}
          open
          onClose={() => setEditing(null)}
          saveLabel={onPick ? "ذخیرهٔ کپی و انتخاب" : undefined}
          onSaved={saved}
          onRenamed={(name) => {
            setEditing({ ...editing, original_name: name });
            reload();
          }}
        />
      )}
    </div>
  );
}

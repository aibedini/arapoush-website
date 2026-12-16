"use client";

/** RFC 9457 problem from OPEX. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

let csrf: string | null = null;
export const setCsrf = (t: string | null) => void (csrf = t);

type StepUpAsk = () => Promise<boolean>;
let askStepUp: StepUpAsk = async () => false;
/** The shell registers the step-up dialog; any request refused with STEP_UP_REQUIRED opens it once. */
export const onStepUp = (fn: StepUpAsk) => void (askStepUp = fn);

async function ensureCsrf() {
  if (csrf) return csrf;
  const r = await fetch("/v1/manage/auth/csrf", { credentials: "same-origin", cache: "no-store" });
  if (!r.ok) throw await toError(r);
  csrf = ((await r.json()) as { csrf: string }).csrf;
  return csrf;
}

async function toError(r: Response) {
  let body: Record<string, unknown> = {};
  try {
    body = await r.json();
  } catch {}
  if (r.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) location.assign(`/login?next=${encodeURIComponent(location.pathname)}`);
  return new ApiError(r.status, String(body.code ?? r.status), String(body.detail ?? body.title ?? r.statusText), body);
}

/** `anonymous`: sign-in calls made before a session exists (no CSRF token yet). */
type Opts = { method?: string; body?: unknown; form?: FormData; bytes?: Blob; raw?: boolean; retried?: boolean; anonymous?: boolean };

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined || opts.form || opts.bytes ? "POST" : "GET");
  const headers: Record<string, string> = { accept: "application/json" };
  if (method !== "GET" && !opts.anonymous) headers["x-csrf-token"] = await ensureCsrf();
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.bytes) headers["content-type"] = "application/octet-stream";
  const r = await fetch(path, { method, headers, credentials: "same-origin", cache: "no-store", body: opts.bytes ?? opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) });
  if (!r.ok) {
    const e = await toError(r);
    if (!opts.retried && e.code === "CSRF") {
      csrf = null;
      return api(path, { ...opts, retried: true });
    }
    if (!opts.retried && e.code === "STEP_UP_REQUIRED" && (await askStepUp())) return api(path, { ...opts, retried: true });
    throw e;
  }
  if (opts.raw) return r as unknown as T;
  return (r.status === 204 ? null : await r.json()) as T;
}

/**
 * A JSON POST (or `method`, e.g. PUT) that reports how much of the request body has gone out (0–1),
 * for large uploads. fetch() cannot report upload progress, so this uses XMLHttpRequest; errors match `api()`.
 */
export async function apiUpload<T = unknown>(path: string, body: unknown, onProgress: (sent: number) => void, o: { method?: string; retried?: boolean } = {}): Promise<T> {
  const retried = !!o.retried;
  const token = await ensureCsrf();
  const payload = JSON.stringify(body);
  const r = await new Promise<{ status: number; text: string }>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open(o.method ?? "POST", path);
    x.withCredentials = true;
    x.setRequestHeader("accept", "application/json");
    x.setRequestHeader("content-type", "application/json");
    x.setRequestHeader("x-csrf-token", token);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.upload.onload = () => onProgress(1);
    x.onload = () => resolve({ status: x.status, text: x.responseText });
    x.onerror = () => reject(new ApiError(0, "NETWORK", "اتصال به سرور قطع شد. دوباره امتحان کنید."));
    x.send(payload);
  });
  if (r.status >= 200 && r.status < 300) return (r.text ? JSON.parse(r.text) : null) as T;
  const e = await toError(new Response(r.text, { status: r.status }));
  if (!retried && e.code === "CSRF") {
    csrf = null;
    return apiUpload(path, body, onProgress, { ...o, retried: true });
  }
  if (!retried && e.code === "STEP_UP_REQUIRED" && (await askStepUp())) return apiUpload(path, body, onProgress, { ...o, retried: true });
  throw e;
}

/** Thumbnail URL for an image path: unpublished OPEX media go through the operator preview. */
export const previewSrc = (src: string) => {
  const m = /^\/media\/(ast_[0-9A-Z]{26}\.\w+)$/.exec(src);
  return m ? `/v1/manage/media/${m[1]}/raw` : src;
};

/**
 * Story helper: answers console API calls from a table (`"GET /v1/…": body`), longest match first,
 * and records writes. Returns the restore function for `beforeEach`.
 */
export function mockApi(routes: Record<string, unknown | ((body: unknown) => unknown)>, writes: { method: string; url: string; body: unknown }[] = []) {
  const real = window.fetch;
  const keys = Object.keys(routes).sort((a, b) => b.length - a.length);
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.includes("/v1/manage/auth/csrf")) return Response.json({ csrf: "story" });
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (method !== "GET") writes.push({ method, url, body });
    const k = keys.find((x) => {
      const [m, p] = x.split(" ");
      return m === method && url.includes(p!);
    });
    if (!k) return real(input, init);
    const v = routes[k];
    return Response.json(typeof v === "function" ? (v as (b: unknown) => unknown)(body) : v);
  }) as typeof fetch;
  return () => {
    window.fetch = real;
  };
}

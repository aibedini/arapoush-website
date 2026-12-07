import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { MediaLibrary, MediaSrc, type Asset } from "./MediaLibrary";

/**
 * Media library (components/MediaLibrary.tsx): a masonry grid where every tile keeps its image's
 * shape, with "edit and crop" (components/media/MediaEditor.tsx) and "copy address" on each tile.
 * Editing saves a new copy; in a picker the copy is picked straight away. Fixture images are drawn
 * here, and the API is mocked.
 */
const shapes: [string, string, number, number, string][] = [
  ["ast_01HZZZZZZZZZZZZZZZZZZZZZZ1", "hero-banner.webp", 3000, 1000, "#c9a27c"],
  ["ast_01HZZZZZZZZZZZZZZZZZZZZZZ2", "tube-white.png", 800, 1600, "#e8e2da"],
  ["ast_01HZZZZZZZZZZZZZZZZZZZZZZ3", "cap-square.jpg", 1200, 1200, "#0d3a5c"],
  ["ast_01HZZZZZZZZZZZZZZZZZZZZZZ4", "factory-line.webp", 1600, 900, "#6b8f71"],
  ["ast_01HZZZZZZZZZZZZZZZZZZZZZZ5", "label-strip.png", 2400, 600, "#b85c38"],
  ["ast_01HZZZZZZZZZZZZZZZZZZZZZZ6", "portrait.jpg", 900, 1200, "#8a6fb0"],
];
const MIME: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg" };
const assets: Asset[] = [
  ...shapes.map(([id, name, width, height], i) => ({ id, mime: MIME[name.split(".").pop()!]!, bytes: 180_000 + i * 40_000, width, height, original_name: name, status: "clean", scan: "clean", public: i % 2 === 0, created_at: "2026-12-07T10:00:00Z", uploaded_by: "Sara" })),
  { id: "ast_01HZZZZZZZZZZZZZZZZZZZZZZ7", mime: "font/woff2", bytes: 42_000, width: null, height: null, original_name: "yekan.woff2", status: "clean", scan: "clean", public: true, created_at: "2026-12-06T10:00:00Z", uploaded_by: "Sara" },
];

/** A small PNG per fixture, in its shape, so the editor's canvas can read it. */
const cache = new Map<string, string>();
const fixture = (a: Asset) => {
  const hit = cache.get(a.id);
  if (hit) return hit;
  const [, , w, h, color] = shapes.find(([id]) => id === a.id) ?? ["", "", 4, 3, "#999"];
  const k = 320 / Math.max(w, h);
  const c = document.createElement("canvas");
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "rgb(255 255 255 / 55%)";
  ctx.beginPath();
  ctx.arc(c.width / 2, c.height / 2, Math.min(c.width, c.height) / 4, 0, Math.PI * 2);
  ctx.fill();
  const url = c.toDataURL("image/png");
  cache.set(a.id, url);
  return url;
};

const calls: { method: string; url: string; body: unknown }[] = [];
const meta = {
  title: "Console/Media library",
  parameters: { layout: "padded" },
  render: (args) => (
    <MediaSrc.Provider value={fixture}>
      <div className="card" style={{ maxInlineSize: 980 }}>
        <div className="card-body">
          <MediaLibrary {...args} />
        </div>
      </div>
    </MediaSrc.Provider>
  ),
  beforeEach: () => {
    calls.length = 0;
    const real = window.fetch;
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      if (init?.method && init.method !== "GET") calls.push({ method: init.method, url, body: init.body ? JSON.parse(String(init.body)) : null });
      if (url.includes("/v1/manage/auth/csrf")) return json({ csrf: "test" });
      if (url.endsWith("/edit")) return json({ ...assets[0], id: "ast_01HZZZZZZZZZZZZZZZZZZZZZZ8", url: "/media/ast_01HZZZZZZZZZZZZZZZZZZZZZZ8.webp", width: 1778, height: 1000, original_name: "hero-banner-edit.webp" });
      if (init?.method === "PATCH") return json({ id: assets[0]!.id, original_name: JSON.parse(String(init.body)).name });
      if (url.includes("/v1/manage/media")) return json(assets);
      return real(input, init);
    }) as typeof fetch;
    return () => {
      window.fetch = real;
    };
  },
} satisfies Meta<typeof MediaLibrary>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The library page: tiles keep their shape; wide banners stay short and tall images tall. */
export const Library: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(await c.findByText("hero-banner.webp")).toBeInTheDocument();
    await expect(c.getAllByRole("button", { name: /^ویرایش و برش/ })).toHaveLength(6);
    await expect(c.queryByRole("button", { name: "ویرایش و برش yekan.woff2" })).toBeNull();
  },
};

/** Crop the banner to 16:9 and save it as a new copy. */
export const CropToRatio: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("button", { name: "ویرایش و برش hero-banner.webp" }));
    const dialog = within(await within(document.body).findByRole("dialog", { name: /ویرایش «hero-banner\.webp»/ }));
    await dialog.findByRole("group", { name: /ناحیهٔ برش: 3000×1000/ });
    await userEvent.click(dialog.getByRole("button", { name: "۱۶:۹" }));
    await dialog.findByRole("group", { name: /ناحیهٔ برش: 1778×1000/ });
    await userEvent.click(dialog.getByRole("button", { name: "ذخیره به‌صورت کپی تازه" }));
    await waitFor(() => expect(calls.find((x) => x.url.endsWith("/edit"))?.body).toMatchObject({ crop: { x: 611, y: 0, width: 1778, height: 1000 }, rotate: 0, compress: "original" }));
    await expect(await c.findByRole("status")).toHaveTextContent("hero-banner-edit.webp");
  },
};

/** In a picker, the saved copy is picked. Rotating swaps the frame the crop reads. */
export const PickerRotate: Story = {
  args: { kinds: ["image/"], onPick: fn() },
  play: async ({ canvasElement, args }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("button", { name: "ویرایش و برش portrait.jpg" }));
    const dialog = within(await within(document.body).findByRole("dialog", { name: /ویرایش «portrait\.jpg»/ }));
    await dialog.findByRole("group", { name: /ناحیهٔ برش: 900×1200/ });
    await userEvent.click(dialog.getByRole("button", { name: /۹۰° راست/ }));
    await dialog.findByRole("group", { name: /ناحیهٔ برش: 1200×900/ });
    await userEvent.click(dialog.getByRole("button", { name: "ذخیرهٔ کپی و انتخاب" }));
    await waitFor(() => expect(calls.find((x) => x.url.endsWith("/edit"))?.body).toMatchObject({ rotate: 90 }));
    await waitFor(() => expect(args.onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "ast_01HZZZZZZZZZZZZZZZZZZZZZZ8" })));
  },
};

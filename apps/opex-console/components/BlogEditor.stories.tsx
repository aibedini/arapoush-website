import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import type { BlogBlock, BlogImage, CoverViews } from "@arapoush/schema";
import { RichEditor } from "@/app/(console)/blog/_components/RichEditor";
import { CoverEditor } from "@/app/(console)/blog/_components/CoverEditor";

/**
 * The magazine's editors: the article body as rich text (Lexical) that reads and writes the post's
 * typed blocks, and the featured image's crop and fit per place (blog cards, homepage, article header).
 */
const sample: BlogBlock[] = [
  { id: "h1", kind: "h", level: 2, text: "تیوب چندلایه چیست؟" },
  { id: "p1", kind: "p", text: "تیوب چندلایه **لایهٔ مانع** دارد و *ماندگاری* را بالا می‌برد؛ ++زیرخط++، ~~خط‌خورده~~، ==هایلایت==، `EVOH`، H~2~O و x^2^. [صفحهٔ محصول](/products/multi-layer-tube)" },
  { id: "l1", kind: "list", ordered: false, items: ["لایهٔ بیرونی", "لایهٔ مانع", "EVOH یا آلومینیوم", "لایهٔ درونی"], indent: [0, 0, 1, 0] },
  { id: "q1", kind: "quote", text: "ساختار درست، نیمی از کیفیت است.", cite: "تیم فنی" },
  { id: "c1", kind: "callout", tone: "tip", title: "نکته", text: "برای ویتامین C تیوب چندلایه بگیرید." },
  { id: "hr1", kind: "hr" },
  { id: "k1", kind: "code", text: "OTR < 0.5 cc/m²·day", lang: "text" },
];

function BodyHarness({ initial }: { initial: BlogBlock[] }) {
  const [blocks, setBlocks] = useState(initial);
  return (
    <div className="stack" style={{ padding: 16, gap: 12 }} dir="rtl">
      <RichEditor blocks={blocks} onChange={setBlocks} readOnly={false} />
      <pre data-testid="out" dir="ltr" tabIndex={0} aria-label="بلوک‌های خروجی" style={{ fontSize: 11, whiteSpace: "pre-wrap", maxBlockSize: 240, overflow: "auto" }}>
        {JSON.stringify(blocks, null, 1)}
      </pre>
    </div>
  );
}

const svg = (w: number, h: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g"><stop offset="0" stop-color="#f4e8df"/><stop offset="1" stop-color="#0d3a5c"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w * 0.7}" cy="${h * 0.5}" r="${h * 0.3}" fill="#fff"/></svg>`)}`;
const cover = { src: svg(1600, 900), width: 1600, height: 900, alt: "تیوب" } as BlogImage;

function CoverHarness() {
  const [state, setState] = useState<{ cover: BlogImage | null; views: CoverViews | undefined }>({ cover, views: { home: { crop: { x: 0.45, y: 0.1, w: 0.5, h: 0.8 }, fit: "cover" } } });
  return (
    <div className="stack" style={{ padding: 16, gap: 12, maxInlineSize: 420 }} dir="rtl">
      <CoverEditor cover={state.cover} views={state.views ?? {}} onChange={(c, v) => setState({ cover: c, views: v })} />
      <pre data-testid="views" dir="ltr" style={{ fontSize: 11 }}>
        {JSON.stringify(state.views)}
      </pre>
    </div>
  );
}

const meta = { title: "Console/BlogEditor", parameters: { layout: "fullscreen" } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Every block and inline format the website renders; typing updates the post's blocks. */
export const RichBody: Story = {
  render: () => <BodyHarness initial={sample} />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const out = c.getByTestId("out");
    await expect(c.getByRole("toolbar", { name: "ابزار ویرایش متن" })).toBeInTheDocument();
    await expect(canvasElement.querySelector(".re-b")?.textContent).toBe("لایهٔ مانع");
    await expect(c.getByRole("button", { name: "پررنگ" })).toBeInTheDocument();
    // The editor reads blocks back unchanged until someone types.
    await expect(out.textContent).toContain('"indent"');
  },
};

/** SunEditor-style toolbar: icon buttons in groups, a paragraph-style drop-down with previews, alignment with icons. */
export const Toolbar: Story = {
  render: () => <BodyHarness initial={sample} />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    for (const name of ["واگرد", "پررنگ", "زیرخط", "کج", "خط‌خورده", "فهرست شماره‌دار", "فهرست نقطه‌ای", "پیوند", "افزودن تصویر", "افزودن جدول"]) await expect(c.getByRole("button", { name })).toBeInTheDocument();
    // Put the caret in the first paragraph, then make it a level-3 heading from the drop-down.
    const para = canvasElement.querySelector(".re-content .re-p") as HTMLElement;
    await userEvent.click(para);
    await userEvent.click(c.getByRole("button", { name: /قالب بند/ }));
    const menu = c.getByRole("menu", { name: "قالب بند" });
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: "سرتیتر ۳" }));
    await waitFor(() => expect(c.getByTestId("out").textContent).toContain('"level": 3'));
    await expect(c.queryByRole("menu")).not.toBeInTheDocument();
    // Alignment drop-down lists its choices with icons.
    await userEvent.click(c.getByRole("button", { name: "چینش" }));
    await expect(within(c.getByRole("menu", { name: "چینش" })).getAllByRole("menuitemradio")).toHaveLength(5);
    await userEvent.keyboard("{Escape}");
    await expect(c.queryByRole("menu")).not.toBeInTheDocument();
  },
};

/** An empty article: the placeholder shows; markdown shortcuts make a heading. */
export const Empty: Story = {
  render: () => <BodyHarness initial={[]} />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const box = c.getByRole("textbox", { name: "متن مقاله" });
    await userEvent.click(box);
    await userEvent.type(box, "## سرتیتر تازه");
    await waitFor(() => expect(c.getByTestId("out").textContent).toContain('"level": 2'));
  },
};

/** The featured image with its per-place crop and fit dialog. */
export const Cover: Story = {
  render: () => <CoverHarness />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(c.getByText(/تنظیم‌شده: صفحهٔ اصلی/)).toBeInTheDocument();
  },
};

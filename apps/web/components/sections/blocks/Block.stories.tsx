import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { dict } from "../../../.storybook/fixtures";
import Block from "./Block";

/**
 * Page-builder blocks (P12). Operators add them in the visual editor; their content lives in the
 * home layout (`sections[i].props`). Text and spacing come from the site's tokens; nothing here is
 * free-form styling.
 */
const meta = {
  title: "Page builder/Block",
  component: Block,
  args: { kind: "richText", id: "block-1", props: {}, locale: "fa", t: dict("fa") },
  render: (args, { globals }) => <Block {...args} locale={globals.locale ?? "fa"} t={dict(globals.locale)} />,
} satisfies Meta<typeof Block>;
export default meta;
type Story = StoryObj<typeof meta>;

const title = { fa: "چرا تیوب چندلایه؟", en: "Why a multi-layer tube?", tr: "Neden çok katmanlı tüp?" };
const body = {
  fa: "لایه‌های محافظ، محصول را از نور و اکسیژن دور نگه می‌دارند.\n\nدر نتیجه ماندگاری بیشتر می‌شود.",
  en: "Barrier layers keep light and oxygen away from the product.\n\nShelf life gets longer as a result.",
  tr: "Bariyer katmanları ürünü ışıktan ve oksijenden korur.\n\nBöylece raf ömrü uzar.",
};

export const RichText: Story = { args: { kind: "richText", props: { eyebrow: { fa: "دانستنی", en: "Good to know" }, title, body } } };

export const ImageText: Story = {
  args: { kind: "imageText", props: { title, body, image: { src: "/images/journal-2.webp", width: 960, height: 1199, alt: { fa: "تیوب‌های چندلایه", en: "Multi-layer tubes" } }, imageSide: "end", button: { label: { fa: "درخواست نمونه", en: "Request samples" }, href: "#contact" } } },
};

export const CallToActionDark: Story = {
  args: { kind: "cta", props: { title: { fa: "آماده‌اید شروع کنیم؟", en: "Ready to start?" }, body: { fa: "نمونه‌ها را در یک هفته می‌فرستیم.", en: "We ship samples within a week." }, button: { label: { fa: "تماس با ما", en: "Contact us" }, href: "#contact" }, tone: "dark" } },
};

/** Questions open and close (details/summary); they also become FAQPage structured data. */
export const Faq: Story = {
  globals: { locale: "en" },
  args: {
    kind: "faq",
    props: {
      title: { en: "Frequently asked questions", fa: "پرسش‌های پرتکرار" },
      items: [
        { q: { en: "What is the minimum order?", fa: "حداقل سفارش چقدر است؟" }, a: { en: "10,000 tubes per size.", fa: "۱۰ هزار تیوب برای هر اندازه." } },
        { q: { en: "Can you print in five colours?", fa: "چاپ پنج‌رنگ دارید؟" }, a: { en: "Yes, with offset or silk screen.", fa: "بله، با افست یا سیلک." } },
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const q = c.getByText("What is the minimum order?");
    await userEvent.click(q);
    await expect(c.getByText("10,000 tubes per size.")).toBeVisible();
  },
};

export const Spacer: Story = { args: { kind: "spacer", props: { size: "m" } } };

/** Product in 3D (3D studio parts) with an industrial photo; without approved parts the photo stands alone. */
export const Product3dPhoto: Story = {
  args: { kind: "product3d", props: { title: { fa: "تیوب قرص جوشان", en: "Effervescent tube" }, body, display: "both", bodyPart: "missing", image: { src: "/images/journal-2.webp", width: 960, height: 1199, alt: { fa: "تیوب قرص جوشان", en: "Effervescent tube" } } } },
};

const pic = (src: string, fa: string, en: string) => ({ image: { src, width: 960, height: 1199 }, caption: { fa, en } });

/** Phase 5: a grid of pictures with captions (2, 3 or 4 columns; one column on phones). */
export const Gallery: Story = {
  args: { kind: "gallery", props: { title: { fa: "کارخانه", en: "The factory" }, columns: "3", gallery: [pic("/images/journal-2.webp", "خط تولید", "Production line"), pic("/images/journal-2.webp", "چاپ افست", "Offset printing"), pic("/images/journal-2.webp", "کنترل کیفیت", "Quality control")] } },
};

/** Key figures (description list: what it counts, then the figure). */
export const Stats: Story = {
  args: {
    kind: "stats",
    props: {
      title: { fa: "آراپوش در یک نگاه", en: "Arapoush at a glance" },
      stats: [
        { value: { fa: "۲۰+", en: "20+" }, label: { fa: "سال تجربه", en: "years of experience" } },
        { value: { fa: "۵۰۰+", en: "500+" }, label: { fa: "مشتری", en: "customers" } },
      ],
    },
  },
};

/** Customer quotes, each with a name and role. */
export const Testimonial: Story = {
  args: { kind: "testimonial", props: { title: { fa: "مشتریان دربارهٔ ما", en: "What customers say" }, quotes: [{ quote: { fa: "تحویل به‌موقع و کیفیت چاپ عالی.", en: "On time, and the print quality is excellent." }, name: { fa: "مریم رضایی", en: "Maryam Rezaei" }, role: { fa: "مدیر خرید", en: "Purchasing manager" } }] } },
};

/** Tabs: arrow keys move between them; every panel is in the HTML. */
export const Tabs: Story = {
  globals: { locale: "en" },
  args: {
    kind: "tabs",
    props: {
      title: { en: "Learn more", fa: "بیشتر بدانید" },
      tabs: [
        { title: { en: "Barrier", fa: "مانع" }, body: { en: "EVOH keeps oxygen out.", fa: "EVOH اکسیژن را دور نگه می‌دارد." } },
        { title: { en: "Printing", fa: "چاپ" }, body: { en: "Up to eight colours.", fa: "تا هشت رنگ." } },
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getByRole("tab", { name: "Barrier" }));
    await userEvent.keyboard("{ArrowRight}");
    await expect(c.getByRole("tab", { name: "Printing" })).toHaveAttribute("aria-selected", "true");
    await expect(c.getByText("Up to eight colours.")).toBeVisible();
  },
};

/** A comparison table with row and column headers. */
export const Compare: Story = {
  args: {
    kind: "compare",
    props: {
      title: { fa: "مقایسهٔ تیوب‌ها", en: "Tubes compared" },
      compareHead: [{ fa: "چندلایه", en: "Multi-layer" }, { fa: "آلومینیومی", en: "Aluminium" }],
      compareRows: [
        { label: { fa: "مانع اکسیژن", en: "Oxygen barrier" }, cells: [{ fa: "عالی", en: "Excellent" }, { fa: "عالی", en: "Excellent" }] },
        { label: { fa: "برگشت شکل", en: "Springs back" }, cells: [{ fa: "بله", en: "Yes" }, { fa: "خیر", en: "No" }] },
      ],
    },
  },
};

/** Milestones in order. */
export const Timeline: Story = {
  args: { kind: "timeline", props: { title: { fa: "مسیر ما", en: "Our journey" }, events: [{ year: { fa: "۱۳۸۳", en: "2004" }, title: { fa: "آغاز", en: "The start" }, body: { fa: "نخستین خط تولید.", en: "The first production line." } }, { year: { fa: "۱۴۰۰", en: "2021" }, title: { fa: "خط چندلایه", en: "Multi-layer line" } }] } },
};

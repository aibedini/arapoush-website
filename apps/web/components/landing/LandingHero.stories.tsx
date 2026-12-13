import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import LandingHero from "./LandingHero";

/**
 * Top of a landing page (phase 8). Operators write it in the visual editor; it holds the page's
 * only H1. With a picture it splits in two columns (one on phones).
 */
const meta = {
  title: "Landing pages/LandingHero",
  component: LandingHero,
  args: {
    locale: "fa",
    hero: {
      eyebrow: { fa: "پیشنهاد ویژه", en: "Special offer" },
      heading: { fa: "تیوب چندلایه با چاپ رایگان", en: "Multi-layer tubes, printing included" },
      lead: { fa: "برای سفارش‌های اول تا پایان خرداد؛ نمونه در یک هفته.", en: "For first orders until June; samples within a week." },
      tone: "light",
    },
  },
  render: (args, { globals }) => <LandingHero {...args} locale={globals.locale ?? "fa"} />,
} satisfies Meta<typeof LandingHero>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TextOnly: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByRole("heading", { level: 1 })).toHaveLength(1);
  },
};

export const DarkWithPicture: Story = {
  args: {
    hero: {
      eyebrow: { fa: "نمایشگاه", en: "Exhibition" },
      heading: { fa: "ما را در نمایشگاه ببینید", en: "Meet us at the fair" },
      lead: { fa: "سالن ۳۸، غرفهٔ ۱۲.", en: "Hall 38, stand 12." },
      image: { src: "/images/journal-2.webp", width: 960, height: 1199, alt: { fa: "تیوب‌های چندلایه", en: "Multi-layer tubes" } },
      tone: "dark",
    },
  },
};

export const English: Story = { globals: { locale: "en" } };

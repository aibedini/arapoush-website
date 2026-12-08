import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import ModuleList, { type License } from "./ModuleList";

/** «ماژول‌ها و اعتبار»: the modules this install is licensed for, and the ones it is not. */
const mod = (key: string, fa: string, licensed: boolean, requires: string[] = []) => ({ key, label: { en: key, fa }, requires, licensed });
const sample: License = {
  mode: "licensed",
  licensee: "Arapoush",
  expiresAt: "2027-12-31T00:00:00.000Z",
  expired: false,
  reason: null,
  modules: [
    mod("core", "هستهٔ OPEX", true),
    mod("website", "سایت شرکتی سه‌زبانه", true),
    mod("blog", "مجلهٔ OPEX (بلاگ)", true),
    mod("blog_ai", "ابزارهای هوش مصنوعی مجله", false, ["blog"]),
    mod("tube", "صفحهٔ تیوب و پیکربندی‌کننده", false, ["studio_3d"]),
    mod("studio_3d", "استودیوی سه‌بعدی", false),
  ],
};

const meta = {
  title: "Console/Modules",
  component: ModuleList,
  parameters: { layout: "padded" },
  args: { data: sample },
} satisfies Meta<typeof ModuleList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Licensed: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(c.getByRole("list", { name: "ماژول‌های فعال" })).toHaveTextContent("مجلهٔ OPEX");
    await expect(c.getByRole("list", { name: "ماژول‌های غیرفعال" })).toHaveTextContent("نیازمند استودیوی سه‌بعدی");
  },
};

export const Expired: Story = {
  args: { data: { ...sample, expiresAt: "2026-01-01T00:00:00.000Z", expired: true } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("alert")).toHaveTextContent("فقط‌خواندنی");
  },
};

export const Unlicensed: Story = { args: { data: { ...sample, mode: "unlicensed", licensee: null, expiresAt: null, modules: sample.modules.map((m) => ({ ...m, licensed: true })) } } };

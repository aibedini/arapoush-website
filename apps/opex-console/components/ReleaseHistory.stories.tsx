import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { ReleaseHistory, type Release } from "./ReleaseHistory";

/**
 * «تغییرات»: the platform's release history by date (month → day), or by version, with filters for the
 * change type, words and a date range. The page shows it to operators with `releases.read` only.
 */
const releases: Release[] = [
  { version: "1.4.1", date: "2026-12-08", title: "اتصال کاتالوگ تیوب به استودیو سه‌بعدی", changes: [{ type: "feat", pr: 29, text: "کاتالوگ تیوب به مونتاژهای استودیو سه‌بعدی وصل شد." }] },
  { version: "1.4.0", date: "2026-12-08", title: "شماره نسخه و صفحهٔ تغییرات", changes: [{ type: "feat", pr: 28, text: "شماره نسخه کنار «کنسول اپراتور»." }, { type: "fix", pr: 26, text: "مقایسهٔ چاپ در موبایل درست نمایش داده می‌شود." }] },
  { version: "1.3.2", date: "2026-11-29", title: "ویرایش بخش‌به‌بخش صفحهٔ قرص جوشان", changes: [{ type: "fix", pr: 9, text: "ویرایش جداگانهٔ هر بخش." }] },
];

const meta = { title: "Console/ReleaseHistory", component: ReleaseHistory, args: { releases } } satisfies Meta<typeof ReleaseHistory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ByDate: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(c.getByRole("tab", { name: "بر اساس تاریخ" })).toHaveAttribute("aria-selected", "true");
    // Two versions merged the same day share one day heading.
    await expect(c.getAllByText(/v1\.4\.[01]/).length).toBeGreaterThan(1);
  },
};

export const FilteredByType: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.selectOptions(c.getByLabelText("نوع تغییر"), "fix");
    await expect(c.getByRole("status")).toHaveTextContent("۲ تغییر");
  },
};

export const ByVersion: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getByRole("tab", { name: "بر اساس نسخه" }));
    await expect(c.getByRole("heading", { name: /v1\.3\.2/ })).toBeInTheDocument();
  },
};

export const Empty: Story = { args: { releases: [] } };

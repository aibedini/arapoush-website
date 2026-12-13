import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { HistoryPanel } from "./HistoryPanel";
import { mockApi } from "./mockApi";

/**
 * Version history (phase 1): who saved each version and when, compare with the current draft,
 * restore into a new draft, or publish an old version again. API mocked.
 */
const writes: { method: string; url: string; body: unknown }[] = [];
const revs = [
  { id: "r3", number: 3, created_at: new Date(Date.now() - 5 * 60_000).toISOString(), note: null, author: "سارا کریمی", author_kind: "human", via_cr_id: null, is_draft: true, is_published: false },
  { id: "r2", number: 2, created_at: new Date(Date.now() - 3 * 3600_000).toISOString(), note: null, author: "دیوان", author_kind: "human", via_cr_id: null, is_draft: false, is_published: true },
  { id: "r1", number: 1, created_at: new Date(Date.now() - 86_400_000).toISOString(), note: "نسخهٔ اول", author: null, author_kind: null, via_cr_id: null, is_draft: false, is_published: false },
];

const meta = {
  title: "Console/Publish/HistoryPanel",
  component: HistoryPanel,
  args: { open: true, onClose: () => {}, canEdit: true, entries: [{ key: "page.home.hero", label: "اسلایدر" }, { key: "global.site", label: "سربرگ و پانویس" }] },
  beforeEach: () => {
    writes.length = 0;
    return mockApi(
      {
        "GET /v1/manage/entries/page.home.hero/revisions": revs,
        "GET /v1/manage/entries/global.site/revisions": [],
        "GET /v1/manage/diff": [{ op: "replace", path: "/slider/settings/interval", old: 9, new: 7 }],
        "GET /v1/manage/revisions/r1": { data: { slider: { settings: { interval: 9 } } } },
        "PUT /v1/manage/entries/page.home.hero": { revision: { id: "r4", number: 4 } },
      },
      writes,
    );
  },
} satisfies Meta<typeof HistoryPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Compare an old version with the draft. */
export const Compare: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await body.findByText("نسخهٔ ۳");
    await userEvent.click(body.getAllByRole("button", { name: /مقایسه/ })[1]!);
    await body.findByText(/اگر نسخهٔ ۱ برگردد/);
  },
};

/** Restoring asks once (in the console, not the browser box) and saves a new draft. */
export const Restore: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await body.findByText("نسخهٔ ۱");
    await userEvent.click(body.getAllByRole("button", { name: /بازگرداندن/ })[1]!);
    await userEvent.click(await body.findByRole("button", { name: "بازگرداندن به پیش‌نویس" }));
    await body.findByText(/در پیش‌نویس گذاشته شد/);
    await expect(writes.some((w) => w.method === "PUT")).toBe(true);
  },
};

/** A viewer sees the history but no way to change it. */
export const ReadOnly: Story = { args: { canEdit: false } };

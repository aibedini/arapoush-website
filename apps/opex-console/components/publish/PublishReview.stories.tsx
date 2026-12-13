import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { PublishReview } from "./PublishReview";
import { mockApi } from "./mockApi";

/**
 * Review before publishing (phase 1): each entry with unpublished edits and its field-level changes
 * since the live version. Entries can be left out; publish now or at a set time. API mocked.
 */
const writes: { method: string; url: string; body: unknown }[] = [];
function Demo() {
  const [open, setOpen] = useState(true);
  const [done, setDone] = useState<string[]>([]);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        بازکردن بررسی
      </button>
      <output data-testid="done">{done.join(",")}</output>
      <PublishReview
        open={open}
        onClose={() => setOpen(false)}
        onDone={setDone}
        entries={[
          { key: "page.home.hero", label: "اسلایدر صفحهٔ اصلی" },
          { key: "page.about", label: "درباره آراپوش" },
          { key: "global.site", label: "سربرگ و پانویس" },
        ]}
      />
    </>
  );
}

const meta = {
  title: "Console/Publish/PublishReview",
  component: Demo,
  beforeEach: () => {
    writes.length = 0;
    return mockApi(
      {
        "GET /v1/manage/entries/page.home.hero": { entry: { draft_revision_id: "r2", published_revision_id: "r1", scheduled_at: null } },
        "GET /v1/manage/entries/page.about": { entry: { draft_revision_id: "a1", published_revision_id: null, scheduled_at: null } },
        "GET /v1/manage/entries/global.site": { entry: { draft_revision_id: "g1", published_revision_id: "g1", scheduled_at: null } },
        "GET /v1/manage/diff": [
          { op: "replace", path: "/slider/slides[id=s1]/copy/title@fa", old: "بسته‌بندی دارویی", new: "بسته‌بندی دارویی و آرایشی" },
          { op: "add", path: "/slider/slides[id=s3]", new: { id: "s3" } },
          { op: "remove", path: "/slider/slides[id=s2]/layers[0]", old: { key: "text-1" } },
        ],
        "POST /publish": { ok: true },
        "POST /schedule": { ok: true },
      },
      writes,
    );
  },
} satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Two entries to publish (one for the first time); the up-to-date one is not listed. */
export const Review: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await body.findByText("اسلایدر صفحهٔ اصلی");
    await expect(body.getByText("نخستین انتشار")).toBeInTheDocument();
    await expect(body.queryByText("سربرگ و پانویس")).toBeNull();
    await expect(body.getByText(/عنوان|title/)).toBeInTheDocument();
  },
};

/** Leaving one entry out publishes only the other. */
export const PublishOne: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByRole("checkbox", { name: "درباره آراپوش" }));
    await userEvent.click(body.getByRole("button", { name: /انتشار الان/ }));
    await expect(within(canvasElement).getByTestId("done")).toHaveTextContent("page.home.hero");
    await expect(writes.filter((w) => w.url.endsWith("/publish")).length).toBe(1);
  },
};

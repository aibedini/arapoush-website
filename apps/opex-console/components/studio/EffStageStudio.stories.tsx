import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { EFF_DEFAULT_STAGE, effFields } from "@arapoush/schema";
import { EffStageStudio } from "./EffStageStudio";

/**
 * 3D studio → effervescent stage (E6): the glass, the tube and the tablets sized beside a live
 * preview of the page. The API is answered by fixtures; the preview frame is blank here.
 */
const schema = { kind: "group", fields: { data: { kind: "group", fields: { stage: effFields().stage } } } };
let calls: string[] = [];

const meta = {
  title: "Console/Effervescent stage",
  component: EffStageStudio,
  parameters: { layout: "padded" },
  beforeEach: () => {
    calls = [];
    localStorage.removeItem("opex:unsaved:product.effervescent.page");
    const real = window.fetch;
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      if (init?.method && init.method !== "GET") calls.push(`${init.method} ${url}`);
      if (url.includes("/v1/manage/auth/csrf")) return json({ csrf: "test" });
      if (url.includes("/v1/manage/preview")) return json({ url: "about:blank#preview" });
      if (url.includes("/v1/manage/entries/product.effervescent.page"))
        return init?.method === "PUT"
          ? json({ revision: { id: "rev_2", number: 2 } })
          : json({ entry: { id: "ent_1", type_key: "product.effervescent.page", draft_revision_id: "rev_1", published_revision_id: "rev_1" }, schema, draft: { id: "rev_1", number: 1, data: { data: { stage: { ...EFF_DEFAULT_STAGE } } } } });
      return real(input, init);
    }) as typeof fetch;
    return () => {
      window.fetch = real;
    };
  },
} satisfies Meta<typeof EffStageStudio>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Glass, tube and tablets each have their own group of sliders. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(await c.findByRole("group", { name: "لیوان" })).toBeInTheDocument();
    await expect(c.getByRole("group", { name: "تیوب" })).toBeInTheDocument();
    await expect(c.getByRole("group", { name: "قرص‌ها" })).toBeInTheDocument();
  },
};

/** A changed height marks the draft unsaved; saving sends the whole entry. */
export const ChangeTubeHeight: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const box = await c.findByRole("spinbutton", { name: /ارتفاع تیوب روی صحنه.*عدد/ });
    await userEvent.clear(box);
    await userEvent.type(box, "120");
    await expect(c.getByText("تغییرات ذخیره‌نشده")).toBeInTheDocument();
    await userEvent.click(c.getByRole("button", { name: "ذخیرهٔ پیش‌نویس" }));
    await waitFor(() => expect(calls).toContain("PUT /v1/manage/entries/product.effervescent.page"));
  },
};

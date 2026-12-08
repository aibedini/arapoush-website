import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import type { Ctas, Device } from "@arapoush/schema";
import { ButtonsPanel } from "./ButtonsPanel";

/**
 * The slider's buttons panel: layout of the group on the device being edited, then each button's
 * text, action (request form, another form, a link, a section), style, icon and colours.
 * The forms list comes from the API (mocked here).
 */
function Panel({ device = "desktop", initial }: { device?: Device; initial?: Ctas }) {
  const [ctas, setCtas] = useState<Ctas | undefined>(initial);
  return (
    <div className="card" style={{ maxInlineSize: 360 }}>
      <div className="card-body ss-fields">
        <ButtonsPanel ctas={ctas} onChange={setCtas} device={device} disabled={false} locale="fa" slot={null} />
        <output data-testid="count">{ctas?.buttons?.length ?? "default"}</output>
      </div>
    </div>
  );
}

const forms = [
  { slug: "request", status: "published", title: { fa: "ارسال درخواست" } },
  { slug: "free-sample", status: "published", title: { fa: "درخواست نمونهٔ رایگان" } },
  { slug: "draft-form", status: "draft", title: { fa: "پیش‌نویس" } },
];

const meta = {
  title: "Console/Slider/ButtonsPanel",
  component: Panel,
  beforeEach: () => {
    const real = window.fetch;
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/v1/manage/forms")) return new Response(JSON.stringify(forms), { headers: { "content-type": "application/json" } });
      return real(input, init);
    }) as typeof fetch;
    return () => {
      window.fetch = real;
    };
  },
} satisfies Meta<typeof Panel>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A slide saved before buttons were editable: the two designed buttons; the first change stores them. */
export const DefaultButtons: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(c.getByTestId("count")).toHaveTextContent("default");
    await userEvent.click(c.getByRole("button", { name: "افزودن دکمه" }));
    await expect(c.getByTestId("count")).toHaveTextContent("3");
  },
};

/** A button that opens another form: only published forms are offered. */
export const OpensAForm: Story = {
  args: { initial: { join: "joined", buttons: [{ key: "a", text: { fa: "نمونهٔ رایگان" }, action: "form", form: "free-sample", style: "light" }, { key: "b", text: { fa: "تماس" }, action: "link", href: "/contact", style: "outline" }] } },
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await c.findByRole("option", { name: /نمونهٔ رایگان/ });
    const pick = c.getByRole("combobox", { name: "کدام فرم؟" });
    await expect(within(pick).queryByRole("option", { name: /پیش‌نویس/ })).toBeNull();
    await expect(pick).toHaveValue("free-sample");
  },
};

/** On mobile the layout fields write to the phone only. */
export const Mobile: Story = { args: { device: "mobile" } };

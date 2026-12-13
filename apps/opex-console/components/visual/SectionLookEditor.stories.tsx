import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import type { SectionLook } from "@arapoush/schema";
import { SectionLookEditor, lookBadges, type Device } from "./SectionLookEditor";

function Harness({ device, initial, onChange }: { device: Device; initial?: SectionLook; onChange: (l: SectionLook | undefined) => void }) {
  const [look, setLook] = useState<SectionLook | undefined>(initial);
  return (
    <div style={{ maxInlineSize: 340 }}>
      <SectionLookEditor
        look={look}
        device={device}
        canEdit
        onPickImage={() => {}}
        onChange={(l) => {
          setLook(l);
          onChange(l);
        }}
      />
      <output data-testid="badges">{lookBadges(look).join(" · ")}</output>
    </div>
  );
}

/** «ظاهر بخش» in the visual editor: background, text colour, spacing per device, anchor and hiding. */
const meta = { title: "Console/Visual/SectionLookEditor", component: Harness, args: { device: "desktop", onChange: fn() } } satisfies Meta<typeof Harness>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Picking a swatch and a space above stores only what was set. */
export const Desktop: Story = {
  play: async ({ canvasElement, args }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getByRole("radio", { name: "سرمه‌ای" }));
    await expect(args.onChange).toHaveBeenLastCalledWith({ background: "navy" });
    await userEvent.selectOptions(c.getByLabelText("فاصلهٔ بالا"), "l");
    await expect(args.onChange).toHaveBeenLastCalledWith({ background: "navy", spaceBefore: "l" });
  },
};

/** On mobile the space goes into the mobile override, and hiding shows as a badge in the section list. */
export const Mobile: Story = {
  args: { device: "mobile", initial: { spaceBefore: "xl" } },
  play: async ({ canvasElement, args }) => {
    const c = within(canvasElement);
    await expect(c.getByText(/فاصله‌ها برای موبایل/)).toBeInTheDocument();
    await userEvent.selectOptions(c.getByLabelText("فاصلهٔ بالا"), "none");
    await expect(args.onChange).toHaveBeenLastCalledWith({ spaceBefore: "xl", mobile: { spaceBefore: "none" } });
    await userEvent.click(c.getByLabelText("تبلت"));
    await expect(c.getByTestId("badges")).toHaveTextContent("بدون تبلت");
  },
};

/** An anchor is cleaned to letters, digits and dashes. */
export const Anchor: Story = {
  play: async ({ canvasElement, args }) => {
    const c = within(canvasElement);
    const input = c.getByLabelText("پیوند مستقیم (#)");
    await userEvent.type(input, "Our Story!");
    await userEvent.tab();
    await expect(args.onChange).toHaveBeenLastCalledWith({ anchor: "ourstory" });
  },
};

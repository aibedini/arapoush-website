import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import type { TextStyle } from "@arapoush/schema";
import { TextStyleEditor, type TextFocus } from "./TextStyleEditor";

const focus: TextFocus = {
  entry: "page.about",
  path: "/hero/title",
  text: "آراپوش گستر تولیدکننده برتر تیوب",
  others: 1,
  look: { fontSize: 48, fontWeight: 500, color: "rgb(3, 29, 47)", fontFamily: "Vazirmatn" },
};

function Harness({ device, locale, onChange }: { device: "desktop" | "tablet" | "mobile"; locale: "fa" | "en" | "tr"; onChange: (s: TextStyle | undefined) => void }) {
  const [style, setStyle] = useState<TextStyle | undefined>();
  return (
    <div style={{ maxInlineSize: 340 }}>
      <TextStyleEditor
        focus={focus}
        style={style}
        locale={locale}
        device={device}
        families={[{ key: "yekan", name: "Yekan Bakh", files: [] }]}
        canEdit
        onClose={() => {}}
        onChange={(s) => {
          setStyle(s);
          onChange(s);
        }}
      />
    </div>
  );
}

/** «سبک متن» in the visual editor: font per language, size per device, weight and colour of one text. */
const meta = { title: "Console/Visual/TextStyleEditor", component: Harness, args: { device: "desktop", locale: "fa", onChange: fn() } } satisfies Meta<typeof Harness>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Font for Persian, desktop size and a site colour; only what was set is stored. */
export const Desktop: Story = {
  play: async ({ canvasElement, args }) => {
    const c = within(canvasElement);
    await userEvent.selectOptions(c.getByLabelText("فونت (فارسی)"), "yekan");
    await expect(args.onChange).toHaveBeenLastCalledWith({ entry: "page.about", path: "/hero/title", font: { fa: "yekan" } });
    await userEvent.type(c.getByLabelText("اندازه (پیکسل)"), "36");
    await userEvent.click(c.getByRole("radio", { name: "سرمه‌ای" }));
    await expect(args.onChange).toHaveBeenLastCalledWith({ entry: "page.about", path: "/hero/title", font: { fa: "yekan" }, size: { desktop: 36 }, color: "navy" });
    await userEvent.click(c.getByRole("button", { name: "برگرداندن به طراحی اصلی" }));
    await expect(args.onChange).toHaveBeenLastCalledWith(undefined);
  },
};

/** On mobile the size is the mobile one; empty falls back to desktop. */
export const Mobile: Story = {
  args: { device: "mobile" },
  play: async ({ canvasElement, args }) => {
    const c = within(canvasElement);
    await userEvent.type(c.getByLabelText("اندازه (پیکسل)"), "22");
    await expect(args.onChange).toHaveBeenLastCalledWith({ entry: "page.about", path: "/hero/title", size: { mobile: 22 } });
  },
};

/** English: the font list is for English text. */
export const English: Story = { args: { locale: "en" } };

import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fireEvent, userEvent, within } from "storybook/test";
import { newLayer, newSlide, type Slider } from "@arapoush/schema";
import { SliderStudio } from "./SliderStudio";

/**
 * The slider builder with one slide and three text layers: multi-select (Shift+click), align,
 * lock, rename, the right-click menu, zoom and guides. Edits stay in the story.
 */
function Demo() {
  const slide = newSlide("slide-1");
  const t = (key: string, x: number, y: number, fa: string) => ({ ...newLayer("text", key), x, y, text: { fa } });
  const [data, setData] = useState<Record<string, unknown>>({ slider: { settings: {}, slides: [{ ...slide, layers: [t("text-1", 10, 20, "یک"), t("text-2", 30, 40, "دو"), t("text-3", 60, 70, "سه")] }] } satisfies Slider });
  const layers = (data.slider as Slider).slides![0]!.layers!;
  return (
    <>
      <SliderStudio data={data} onChange={setData} canEdit />
      <output data-testid="ys">{layers.map((l) => `${l.key}:${l.y}`).join(" ")}</output>
      <output data-testid="locked">{layers.filter((l) => l.locked).map((l) => l.key).join(",")}</output>
    </>
  );
}

const meta = { title: "Console/Slider/SliderStudio", component: Demo } satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Shift+click two layers in the list, then line their tops up. */
export const AlignTwo: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getByRole("button", { name: /^یک/ }));
    fireEvent.click(c.getByRole("button", { name: /^دو/ }), { shiftKey: true });
    await c.findByText("2 لایهٔ انتخاب‌شده");
    await userEvent.click(c.getByRole("button", { name: "تراز بالا" }));
    await expect(c.getByTestId("ys")).toHaveTextContent("text-1:20 text-2:20 text-3:70");
  },
};

/** Lock a layer from its row; the lock shows in the list. */
export const Lock: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getAllByRole("button", { name: "قفل" })[0]!);
    await expect(c.getByTestId("locked")).not.toBeEmptyDOMElement();
  },
};

/** Zoom in, with the safe area and centre lines on. */
export const Zoomed: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(c.getByRole("button", { name: "بزرگ‌نمایی" }));
    await expect(c.getByRole("button", { name: /اندازهٔ کادر/ })).toHaveTextContent("125٪");
  },
};

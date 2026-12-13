import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { newLayer } from "@arapoush/schema";
import { SlideTimeline } from "./SlideTimeline";

const layers = [
  { ...newLayer("text", "title"), name: "تیتر", animation: { type: "up" as const, delay: 0.2, duration: 0.8 } },
  { ...newLayer("button", "cta"), name: "دکمه", animation: { type: "fade" as const, delay: 1, duration: 0.6, loop: "pulse" as const } },
];

/** The slide's layer entrances on its own time: drag bars, or use the arrow keys. */
const meta = {
  title: "Console/Slider/SlideTimeline",
  component: SlideTimeline,
  args: { layers, seconds: 7, selected: ["title"], onSelect: fn(), onChange: fn(), onStart: fn(), canEdit: true, label: (l: { name?: string }) => l.name ?? "" },
  render: (args) => (
    <div dir="rtl" style={{ maxInlineSize: 720 }}>
      <SlideTimeline {...args} />
    </div>
  ),
} satisfies Meta<typeof SlideTimeline>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Arrow keys move a layer's start by 0.1 s; with Shift they change its length (right-to-left aware). */
export const Keyboard: Story = {
  play: async ({ canvasElement, args }) => {
    const c = within(canvasElement);
    const bar = c.getByRole("slider", { name: /تیتر/ });
    bar.focus();
    await userEvent.keyboard("{ArrowLeft}");
    await expect(args.onChange).toHaveBeenLastCalledWith("title", expect.objectContaining({ delay: 0.3 }));
    await userEvent.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    await expect(args.onChange).toHaveBeenLastCalledWith("title", expect.objectContaining({ duration: 0.9 }));
  },
};

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { SLIDER_SHORTCUTS } from "@/components/slider/SliderStudio";
import { ShortcutHelp } from "./ShortcutHelp";

/** The editors' keyboard shortcuts: the button, or «?» outside a text field. */
const meta = { title: "Console/UX/ShortcutHelp", component: ShortcutHelp, args: { title: "میان‌برهای اسلایدساز", shortcuts: SLIDER_SHORTCUTS } } satisfies Meta<typeof ShortcutHelp>;
export default meta;
type Story = StoryObj<typeof meta>;

/** «?» opens the list. */
export const QuestionMark: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.keyboard("?");
    await expect(await body.findByText("رونوشت لایه")).toBeInTheDocument();
  },
};

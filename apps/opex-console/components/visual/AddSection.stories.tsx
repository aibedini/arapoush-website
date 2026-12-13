import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { newBlock } from "@arapoush/schema";
import { AddSection } from "./AddSection";

const cta = newBlock("cta", "cta-1");
const faq = newBlock("faq", "faq-1");

/** «افزودن بخش»: a new block, a saved one from the library, or a copy of a block on another page. */
const meta = {
  title: "Console/Visual/AddSection",
  component: AddSection,
  args: {
    open: true,
    onClose: fn(),
    onAdd: fn(),
    onRemoveSaved: fn(),
    onLoadOthers: fn(),
    canEdit: true,
    labelOf: (t: string) => ({ cta: "دعوت به اقدام", faq: "پرسش‌های پرتکرار" })[t] ?? t,
    saved: [{ id: "s1", name: "دعوت تابستانی", section: { type: "cta", props: cta.props, look: { background: "navy", ink: "light" } } }],
    others: [{ key: "tube", label: "تیوب چندلایه", blocks: [{ ...faq, id: "faq-1" }] }],
    children: <p>بلوک‌های تازه</p>,
  },
} satisfies Meta<typeof AddSection>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A saved block goes in with its look. */
export const FromLibrary: Story = {
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole("tab", { name: /کتابخانه/ }));
    await userEvent.click(body.getByRole("button", { name: /^دعوت تابستانی/ }));
    await expect(args.onAdd).toHaveBeenCalledWith(expect.objectContaining({ type: "cta", look: { background: "navy", ink: "light" } }));
  },
};

/** A block of another page is copied, not linked. */
export const FromAnotherPage: Story = {
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole("tab", { name: "از صفحه‌های دیگر" }));
    await expect(body.getByText("تیوب چندلایه")).toBeInTheDocument();
    await userEvent.click(body.getByRole("button", { name: /پرسش‌های پرتکرار/ }));
    await expect(args.onAdd).toHaveBeenCalledWith(expect.objectContaining({ type: "faq" }));
  },
};

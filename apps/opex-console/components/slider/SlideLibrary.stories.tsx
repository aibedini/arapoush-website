import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { SLIDE_TEMPLATES } from "@arapoush/schema";
import { SlideLibrary } from "./SlideLibrary";

/** «اسلاید تازه»: built-in templates and slides the team saved to the library. */
const meta = {
  title: "Console/Slider/SlideLibrary",
  component: SlideLibrary,
  args: {
    open: true,
    onClose: fn(),
    onPick: fn(),
    canEdit: true,
    library: { saved: [{ id: "slide-a", name: "کمپین پاییز", slide: SLIDE_TEMPLATES[1]!.make("autumn") }], save: fn(), remove: fn() },
  },
} satisfies Meta<typeof SlideLibrary>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Picking a template hands back a maker for a slide with a fresh key. */
export const PickTemplate: Story = {
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole("button", { name: /تیره با دکمه/ }));
    const make = (args.onPick as ReturnType<typeof fn>).mock.calls[0]![0] as (k: string) => { key: string; tone?: string };
    await expect(make("slide-9")).toMatchObject({ key: "slide-9", tone: "dark" });
  },
};

/** A saved slide can be removed from the library. */
export const RemoveSaved: Story = {
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(body.getByRole("button", { name: "حذف «کمپین پاییز» از کتابخانه" }));
    await expect(args.library!.remove).toHaveBeenCalledWith("slide-a");
  },
};

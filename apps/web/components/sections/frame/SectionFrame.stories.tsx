import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import SectionFrame from "./SectionFrame";

/**
 * How a section sits on its page (phase 3, OPEX visual editor → «ظاهر بخش»): background, text
 * colour, extra space per device, a contained width, an `#anchor`, and hiding per device or
 * language. Without a look the section is rendered as it is.
 */
const Body = ({ text }: { text: string }) => (
  <div style={{ padding: 24 }}>
    <h2 style={{ margin: 0 }}>{text}</h2>
    <p style={{ margin: "8px 0 0" }}>Section content</p>
  </div>
);
const meta = {
  title: "Sections/SectionFrame",
  component: SectionFrame,
  args: { locale: "en", children: <Body text="Our story" /> },
} satisfies Meta<typeof SectionFrame>;
export default meta;
type Story = StoryObj<typeof meta>;

/** No look: nothing is added around the section. */
export const Plain: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-bg], [id]")).toBeNull();
  },
};

/** Navy background with light text, large space above, and a link anchor. */
export const NavyWithAnchor: Story = {
  args: { look: { background: "navy", ink: "light", spaceBefore: "l", spaceAfter: "m", anchor: "story" } },
  play: async ({ canvasElement }) => {
    const frame = canvasElement.querySelector<HTMLElement>("#story")!;
    await expect(frame).toHaveAttribute("data-sb", "l");
    await expect(getComputedStyle(frame).backgroundColor).toBe("rgb(3, 29, 47)");
  },
};

/** Hidden in English: the section is not rendered at all in that language. */
export const HiddenInLanguage: Story = {
  args: { look: { hideLocales: ["en"] } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText("Our story")).toBeNull();
  },
};

/** Contained width on a cream background. */
export const Contained: Story = {
  args: { look: { background: "cream", width: "contained" } },
};

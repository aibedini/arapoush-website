import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { LayerMenu, type MenuAction } from "./LayerMenu";

/** The right-click menu of a stage layer; arrow keys move, Enter picks, Esc closes. */
function Demo({ count = 1, locked = false, canEdit = true }: { count?: number; locked?: boolean; canEdit?: boolean }) {
  const [picked, setPicked] = useState<MenuAction | "closed" | "">("");
  return (
    <>
      <output data-testid="picked">{picked}</output>
      {picked === "" && <LayerMenu x={40} y={60} count={count} locked={locked} canEdit={canEdit} onPick={setPicked} onClose={() => setPicked("closed")} />}
    </>
  );
}
const meta = { title: "Console/Slider/LayerMenu", component: Demo } satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Keyboard: down twice from «کپی» reaches «رونوشت». */
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(c.getByRole("menuitem", { name: "کپی" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    await expect(c.getByTestId("picked")).toHaveTextContent("duplicate");
  },
};

/** Three layers selected, the first locked. */
export const ManySelected: Story = { args: { count: 3, locked: true } };

/** A viewer can only copy. */
export const ReadOnly: Story = { args: { canEdit: false } };

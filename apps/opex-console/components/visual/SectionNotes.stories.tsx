import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import type { EditorNote } from "@arapoush/schema";
import { SectionNotes } from "./SectionNotes";

function Demo() {
  const [notes, setNotes] = useState<EditorNote[]>([{ id: "n1", page: "about", section: "story", kind: "comment", text: "عکس این بخش قدیمی است.", author: "مریم", at: "2026-12-12T09:00:00Z" }]);
  return (
    <div style={{ maxInlineSize: 340 }}>
      <SectionNotes
        title="یادداشت‌های این بخش"
        notes={notes}
        me="دیوان"
        canEdit
        onAdd={(text) => setNotes((l) => [...l, { id: `n${l.length + 1}`, page: "about", section: "story", kind: "comment", text, author: "دیوان", at: "2026-12-13T09:00:00Z" }])}
        onToggle={(id) => setNotes((l) => l.map((n) => (n.id === id ? { ...n, resolved: !n.resolved } : n)))}
        onRemove={(id) => setNotes((l) => l.filter((n) => n.id !== id))}
      />
    </div>
  );
}

/** Comments on a section of the visual editor (phase 7): add, mark done, show done ones again. */
const meta = { title: "Console/Visual/SectionNotes", component: Demo } satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AddAndResolve: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.type(c.getByLabelText("یادداشت تازه"), "عنوان را کوتاه‌تر کنیم");
    await userEvent.click(c.getByRole("button", { name: "افزودن یادداشت" }));
    await expect(c.getByText("عنوان را کوتاه‌تر کنیم")).toBeInTheDocument();
    await userEvent.click(c.getAllByRole("button", { name: /انجام شد/ })[0]!);
    await expect(c.queryByText("عکس این بخش قدیمی است.")).toBeNull();
    await userEvent.click(c.getByRole("button", { name: /انجام‌شده‌ها/ }));
    await expect(c.getByText("عکس این بخش قدیمی است.")).toBeInTheDocument();
  },
};

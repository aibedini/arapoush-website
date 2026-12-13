import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { useFeedback } from "./Feedback";

/**
 * In-app confirmation and notices (the shell and Storybook wrap pages in `FeedbackProvider`).
 * A delete happens at once and its notice offers «برگردان»; a real question uses `confirm()`.
 */
function Demo() {
  const { confirm, toast } = useFeedback();
  const [items, setItems] = useState(["اسلاید ۱", "اسلاید ۲"]);
  const [answer, setAnswer] = useState("");
  return (
    <div className="stack" style={{ maxInlineSize: 420 }}>
      <ul data-testid="items">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <button
        type="button"
        className="btn"
        onClick={() => {
          const before = items;
          setItems(items.slice(1));
          toast(`«${before[0]}» حذف شد.`, { undo: () => setItems(before) });
        }}
      >
        حذف اولی
      </button>
      <button type="button" className="btn" onClick={async () => setAnswer((await confirm({ title: "همین الان منتشر شود؟", ok: "انتشار" })) ? "yes" : "no")}>
        پرسیدن
      </button>
      <output data-testid="answer">{answer}</output>
    </div>
  );
}

const meta = { title: "Console/UX/Feedback", component: Demo } satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Delete, then take it back from the notice. */
export const UndoToast: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(c.getByRole("button", { name: "حذف اولی" }));
    await expect(c.getByTestId("items")).not.toHaveTextContent("اسلاید ۱");
    await userEvent.click(await body.findByRole("button", { name: "برگردان" }));
    await expect(c.getByTestId("items")).toHaveTextContent("اسلاید ۱");
  },
};

/** The confirmation names its action on the button. */
export const Confirm: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(c.getByRole("button", { name: "پرسیدن" }));
    await userEvent.click(await body.findByRole("button", { name: "انتشار" }));
    await expect(c.getByTestId("answer")).toHaveTextContent("yes");
  },
};

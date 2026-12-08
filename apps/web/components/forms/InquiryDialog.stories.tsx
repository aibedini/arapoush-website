import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { systemPublicForm } from "@arapoush/schema";
import type { PublicForm } from "@/lib/forms";
import { dict } from "../../.storybook/fixtures";
import InquiryDialog from "./InquiryDialog";

const request = systemPublicForm("request") as PublicForm;

/** The dialog fades and tilts in; checks (and the axe scan after them) wait for it to settle. */
async function opened() {
  const d = within(document.body);
  const dialog = await d.findByRole("dialog");
  await waitFor(() => expect(getComputedStyle(dialog).opacity).toBe("1"), { timeout: 3000 });
  await waitFor(() => expect(dialog.style.transform).toMatch(/^(none|)$|scale\(1\)/), { timeout: 3000 });
  return d;
}

/**
 * Every "request a quote" link on the site (header, hero, closing call to action, printing,
 * effervescent tube) opens the OPEX `request` form in this dialog. The visitor picks the department;
 * the submission becomes a ticket for that department's team.
 */
const meta = {
  title: "Forms/InquiryDialog",
  component: InquiryDialog,
  args: { form: request, t: dict("fa").forms, locale: "fa", email: "sales@arapoush.com", ask: {}, onClose: () => {}, returnFocus: () => {} },
  render: (args, { globals }) => <InquiryDialog {...args} locale={globals.locale ?? "fa"} t={dict(globals.locale).forms} />,
} satisfies Meta<typeof InquiryDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Open, nothing chosen: the department list asks to choose. */
export const Open: Story = {
  play: async () => {
    const d = await opened();
    await expect(d.getByRole("dialog")).toBeVisible();
    await expect(d.getByRole("combobox")).toHaveValue("");
  },
};

export const English: Story = { globals: { locale: "en" }, play: async () => void (await opened()) };

/** A link with `data-inquiry-department="design"` opens with that department chosen. */
export const DepartmentPreset: Story = {
  args: { ask: { department: "design" } },
  play: async () => {
    const d = await opened();
    await expect(d.getByRole("combobox")).toHaveValue("design");
  },
};

/** Submitting empty marks the required fields (department, name, phone, reply method, message). */
export const ValidationErrors: Story = {
  play: async () => {
    const d = await opened();
    await userEvent.click(d.getByRole("button", { name: /ارسال/ }));
    await expect(await d.findByText(dict("fa").forms.fix)).toBeVisible();
    await expect(d.getByRole("combobox")).toHaveAttribute("aria-invalid", "true");
  },
};

const careers = systemPublicForm("careers") as PublicForm;

/** A button chose another form (`data-inquiry-form`): the dialog shows that form with its own title. */
export const AnotherForm: Story = {
  args: { form: careers, ask: { form: careers } },
  play: async () => {
    const d = await opened();
    await expect(d.getByRole("heading", { level: 2, name: careers.title.fa })).toBeVisible();
  },
};

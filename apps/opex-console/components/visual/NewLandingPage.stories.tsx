import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { NewLandingPage } from "./NewLandingPage";

/** «صفحهٔ فرود تازه»: name, address, template and languages; the address is checked as you type. */
const meta = {
  title: "Console/Visual/NewLandingPage",
  component: NewLandingPage,
  args: { open: true, onClose: fn(), onCreate: fn(), taken: ["fair-2027"] },
} satisfies Meta<typeof NewLandingPage>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A product page in English only. */
export const CreatesFromTemplate: Story = {
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.type(body.getByLabelText("نام صفحه"), "Spring offer");
    await expect(body.getByLabelText("نشانی صفحه")).toHaveValue("spring-offer");
    await userEvent.click(body.getByRole("radio", { name: /معرفی محصول/ }));
    await userEvent.click(body.getByRole("checkbox", { name: "انگلیسی" }));
    await userEvent.click(body.getByRole("button", { name: "ساخت صفحه" }));
    await expect(args.onCreate).toHaveBeenCalledWith({ name: "Spring offer", slug: "spring-offer", template: "product", locales: ["en"] });
  },
};

/** An address another page has (or the site uses) is refused with the reason. */
export const TakenAddress: Story = {
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.type(body.getByLabelText("نام صفحه"), "نمایشگاه");
    await userEvent.type(body.getByLabelText("نشانی صفحه"), "fair-2027");
    await userEvent.click(body.getByRole("button", { name: "ساخت صفحه" }));
    await expect(body.getByRole("textbox", { name: "نشانی صفحه" })).toHaveAttribute("aria-invalid", "true");
    await expect(body.getByText("صفحهٔ دیگری همین نشانی را دارد.")).toBeInTheDocument();
    await expect(args.onCreate).not.toHaveBeenCalled();
  },
};

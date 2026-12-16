import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import seed from "@arapoush/schema/generated/seed.json";
import { CatalogueManager } from "./CatalogueManager";

/**
 * Catalogue → tube catalogue manager: every tab edits one local draft, the bottom bar saves it and
 * the header publishes. The API is answered by fixtures (the generated seed catalogue) here.
 */
const catalogue = (seed as Record<string, unknown>)["product.tube.catalogue"];
const box = { min: [0, 0, 0], max: [35, 120, 35], size: [35, 120, 35] };
const studioParts = [
  { id: "cad_body", line: "tube", kind: "body", name: { fa: "بدنهٔ گرد ۳۵" }, source_name: "body35.step", status: "approved", url: "/none.glb", mounting: { axis: "+Y", anchorMm: [17.5, 120, 17.5], neckDiameterMm: 20 }, bbox: box },
  { id: "cad_shoulder", line: "tube", kind: "shoulder", name: { fa: "شانهٔ ۳۵" }, source_name: "shoulder35.step", status: "approved", url: "/none.glb", mounting: { axis: "-Y", anchorMm: [0, 0, 0], neckDiameterMm: 35, neck: { anchorMm: [0, 14, 0], neckDiameterMm: 20 } }, bbox: { ...box, size: [35, 16, 35] } },
  { id: "cad_cap", line: "tube", kind: "closure", name: { fa: "فلیپ‌تاپ ۲۰" }, source_name: "flip20.step", status: "approved", url: "/none.glb", mounting: { axis: "-Y", anchorMm: [0, 2, 0], neckDiameterMm: 20 }, bbox: { ...box, size: [24, 22, 24] } },
];
let saved: { data: Record<string, unknown>; base_revision_id: string | null } | null = null;

const meta = {
  title: "Console/Tube catalogue manager",
  component: CatalogueManager,
  beforeEach: () => {
    saved = null;
    history.replaceState(null, "", "#overview");
    localStorage.removeItem("opex:unsaved:product.tube.catalogue");
    const real = window.fetch;
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
      if (url.includes("/v1/manage/entries/product.tube.catalogue") && init?.method === "PUT") {
        saved = JSON.parse(String(init.body));
        return json({ ok: true });
      }
      if (url.includes("/v1/manage/entries/product.tube.catalogue"))
        return json({ entry: { draft_revision_id: "rev_2", published_revision_id: "rev_1" }, draft: { id: "rev_2", number: 2, data: catalogue, created_at: "2026-11-12T10:00:00Z" } });
      if (url.includes("/v1/manage/auth/csrf")) return json({ csrf: "test" });
      if (url.includes("/v1/manage/catalogue/tube/models")) return json([]);
      if (url.includes("/v1/manage/catalogue/parts")) return json(studioParts);
      if (url.includes("/v1/manage/entries/product.parts")) return json({ entry: { draft_revision_id: "rev_p" }, draft: { id: "rev_p", number: 3, data: { assemblies: [{ id: "flip35-round", line: "tube", name: { fa: "فلیپ‌تاپ ۳۵ روی بدنهٔ گرد" }, body: "cad_body", shoulder: "cad_shoulder", closure: "cad_cap" }] }, created_at: "2026-12-08T10:00:00Z" } });
      return real(input, init);
    }) as typeof fetch;
    return () => {
      window.fetch = real;
    };
  },
} satisfies Meta<typeof CatalogueManager>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Overview: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(await c.findByRole("tab", { name: /نمای کلی/ })).toHaveAttribute("aria-selected", "true");
    await expect(c.getByText("نقشهٔ سازگاری درب‌ها")).toBeVisible();
  },
};

/** A closure's fit per diameter; a new fit starts with its neighbour's colours. Undo puts it back. */
export const ClosureFit: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("tab", { name: /درب‌ها/ }));
    const fit = await c.findByLabelText("گرد Ø60: سازگاری");
    await userEvent.selectOptions(fit, "confirm");
    await expect(c.getByLabelText("گرد Ø60: سفید")).toBeEnabled();
    await expect(c.getByRole("region", { name: "ذخیرهٔ پیش‌نویس" })).toBeVisible();
    await userEvent.click(c.getByRole("button", { name: /برگرداندن/ }));
    await expect(c.getByLabelText("گرد Ø60: سازگاری")).toHaveValue("");
  },
};

/** Lengths are added in one go and kept in order. */
export const ShapeSizes: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("tab", { name: /شکل‌ها و سایزها/ }));
    await userEvent.click(await c.findByRole("button", { name: /^Ø19/ }));
    const before = c.getAllByLabelText(/^طول ردیف/).length;
    await userEvent.type(c.getByLabelText(/افزودن طول‌ها/), "57 200{Enter}");
    await waitFor(() => expect(c.getAllByLabelText(/^طول ردیف/)).toHaveLength(before + 2));
    const values = c.getAllByLabelText(/^طول ردیف/).map((i) => Number((i as HTMLInputElement).value));
    await expect(values).toEqual([...values].sort((a, b) => a - b));
  },
};

/** Renaming a closure id renames it in samples and structures too, and saves against the draft. */
export const RenameAndSave: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("tab", { name: /درب‌ها/ }));
    await userEvent.click(await c.findByRole("button", { name: /^درب فلیپ‌تاپ پیچی فلیپ‌تاپ/ }));
    const id = c.getByLabelText("شناسه");
    await userEvent.clear(id);
    await userEvent.type(id, "flipTopCap{Enter}");
    await userEvent.click(c.getByRole("button", { name: /ذخیرهٔ پیش‌نویس/ }));
    await waitFor(() => expect(saved).not.toBeNull());
    const data = saved!.data as { closures: { id: string }[]; samples: { closure?: string }[] };
    await expect(saved!.base_revision_id).toBe("rev_2");
    await expect(data.closures.some((x) => x.id === "flipTopCap")).toBe(true);
    await expect(data.samples.some((s) => s.closure === "flipTop")).toBe(false);
    await expect(data.samples.some((s) => s.closure === "flipTopCap")).toBe(true);
  },
};

/** The 3D tab lists the studio's tube parts and assemblies; a new link points at an assembly and is saved. */
export const StudioLink: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("tab", { name: /مدل‌های سه‌بعدی/ }));
    await expect(await c.findByRole("button", { name: /^فلیپ‌تاپ ۳۵ روی بدنهٔ گرد.*شانهٔ ۳۵/ })).toBeVisible();
    await expect(c.getByRole("region", { name: "شانه‌ها" })).toBeVisible();
    await userEvent.click(c.getByRole("button", { name: "لینک تازه برای فلیپ‌تاپ ۳۵ روی بدنهٔ گرد" }));
    await expect(await c.findByRole("group", { name: "لینک 1" })).toBeVisible();
    await userEvent.click(c.getByRole("button", { name: /ذخیرهٔ پیش‌نویس/ }));
    await waitFor(() => expect(saved).not.toBeNull());
    const links = (saved!.data as { links3d?: { assembly: string }[] }).links3d ?? [];
    await expect(links.map((l) => l.assembly)).toEqual(["flip35-round"]);
  },
};

/** A new title (e.g. «نازل») joins the shape's 3D family list and is chosen. */
export const CustomFamily: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("tab", { name: /شکل‌ها و سایزها/ }));
    await userEvent.click(await c.findByRole("button", { name: /عنوان تازه/ }));
    await userEvent.type(c.getByLabelText("نام فارسی"), "نازل");
    await userEvent.type(c.getByLabelText("نام انگلیسی"), "Nozzle");
    await userEvent.click(c.getByRole("button", { name: "افزودن و انتخاب" }));
    await expect(c.getByLabelText("مدل سه‌بعدی")).toHaveValue("nozzle");
  },
};

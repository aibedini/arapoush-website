import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { PartsLibrary } from "./PartsLibrary";
// A small converted model (OpenCascade's conical test part), so the stage really renders.
import glb from "./fixtures/conical.glb?url";

/**
 * 3D studio → parts library (S2): bodies and closures of every product line from factory STEP,
 * named, categorised, mounted and approved into `product.parts`. The API is answered by fixtures.
 */
const base = { source_kind: "step", url: glb, triangles: 18000, parts: 1, simplified: false, closure_id: null, created_at: "2026-11-28T10:00:00Z", approved_at: null };
const parts = [
  { ...base, id: "cad_b1", line: "effervescent", kind: "body", name: { fa: "بدنهٔ تیوب ۲۷", en: "Tube body 27" }, category: null, source_name: "eff-body-27.step", status: "approved", bbox: { min: [-14, 0, -14], max: [14, 150, 14], size: [28, 150, 28] }, mounting: { axis: "-X", anchorMm: [-19, 0, 27.5], neckDiameterMm: 10.9 }, suggested: null },
  { ...base, id: "cad_s1", line: "effervescent", kind: "shoulder", name: { fa: "شانهٔ ۲۷" }, category: null, source_name: "eff-shoulder-27.step", status: "needs_review", bbox: { min: [-14, -14, 0], max: [14, 14, 16], size: [28, 28, 16] }, mounting: null, suggested: { axis: "-Z", anchorMm: [0, 0, 0], neckDiameterMm: 27, confidence: "low" } },
  { ...base, id: "cad_c1", line: "effervescent", kind: "closure", name: { fa: "درب فنری" }, category: "spiral", source_name: "eff-spiral-cap.step", status: "needs_review", bbox: { min: [-15, -15, 0], max: [15, 15, 22], size: [30, 30, 22] }, mounting: null, suggested: { axis: "+X", anchorMm: [-12, 0, 27.5], neckDiameterMm: 26.2, confidence: "high" } },
  { ...base, id: "cad_c2", line: "effervescent", kind: "closure", name: { fa: "درب ساده" }, category: null, source_name: "eff-plain-cap.step", status: "approved", bbox: { min: [-15, -15, 0], max: [15, 15, 20], size: [30, 30, 20] }, mounting: { axis: "+X", anchorMm: [-12, 0, 27.5], neckDiameterMm: 26.2 }, suggested: null },
  { ...base, id: "cad_n1", line: "effervescent", kind: "nozzle", name: { fa: "نازل چشم" }, category: null, source_name: "eye-nozzle.step", status: "needs_review", bbox: { min: [-6, -6, 0], max: [6, 6, 18], size: [12, 12, 18] }, mounting: null, suggested: null },
  { ...base, id: "cad_p1", line: "effervescent", kind: "pump", name: { fa: "پمپ ۲۴" }, category: null, source_name: "pump-24.step", status: "needs_review", bbox: { min: [-12, -12, 0], max: [12, 12, 40], size: [24, 24, 40] }, mounting: null, suggested: null },
  { ...base, id: "cad_j1", line: "jar", kind: "body", name: null, category: null, source_name: "jar-50.step", status: "needs_review", bbox: { min: [-30, 0, -30], max: [30, 40, 30], size: [60, 40, 60] }, mounting: null, suggested: null },
];
const assemblies = [{ id: "eff-pump", line: "effervescent", name: { fa: "درب ساده روی بدنه" }, body: "cad_b1", closure: "cad_c2" }];
let calls: string[] = [];

const meta = {
  title: "Console/Parts library",
  component: PartsLibrary,
  parameters: { layout: "padded" },
  beforeEach: () => {
    calls = [];
    const real = window.fetch;
    window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      if (init?.method && init.method !== "GET") calls.push(`${init.method} ${url}`);
      if (url.includes(".glb")) return real(input, init);
      if (url.includes("/v1/manage/auth/csrf")) return json({ csrf: "test" });
      if (url.includes("/v1/manage/entries/product.parts")) return json({ draft: { id: "rev_1", data: { lines: [{ id: "effervescent", name: { fa: "تیوب قرص جوشان" } }], kinds: [{ id: "pump", name: { fa: "پمپ", en: "Pump" }, role: "closure" }], assemblies } } });
      if (url.endsWith("/usage")) return json(url.includes("cad_b1") ? { assemblies: [{ id: "eff-spiral", name: { fa: "درب فنری روی بدنه" } }], catalogue: false, pages: [] } : { assemblies: [], catalogue: false, pages: [{ type: "page.home.layout", slug: "main", draft: true, published: true }] });
      if (url.endsWith("/parts/assemblies")) return json({ assemblies: JSON.parse(String(init?.body)).assemblies, revision: { id: "rev_2", number: 2 } });
      if (init?.method === "DELETE") return json({ part: {}, revision: { id: "rev_2", number: 2 } });
      if (url.endsWith("/parts/kinds")) return json({ kinds: JSON.parse(String(init?.body)).kinds, revision: { id: "rev_2", number: 2 } });
      if (url.endsWith("/approve")) return json({ part: {}, revision: { id: "rev_2", number: 2 } });
      if (url.includes("/v1/manage/catalogue/parts/")) return json({});
      if (url.includes("/v1/manage/catalogue/parts")) return init?.method === "POST" ? json(parts[1], 201) : json(parts);
      return real(input, init);
    }) as typeof fetch;
    return () => {
      window.fetch = real;
    };
  },
} satisfies Meta<typeof PartsLibrary>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Effervescent: Story = {};

/** Another line lists only its own parts. */
export const OtherLine: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.selectOptions(await c.findByLabelText("لاین محصول"), "jar");
    await expect(await c.findByRole("button", { name: /بدنه: jar-50\.step/ })).toBeInTheDocument();
    await expect(c.queryByRole("button", { name: /درب فنری/ })).toBeNull();
  },
};

/** Picking the closure fills the tools; the suggestion is the mounting, the colour is saved with approval. */
export const ApproveClosure: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("button", { name: /درب: درب فنری/ }));
    await expect(await c.findByLabelText("قطر گلو (mm)")).toHaveValue(26.2);
    await userEvent.selectOptions(c.getByLabelText("جنس"), "gloss");
    await userEvent.click(c.getByRole("button", { name: "اعمال روی همه" }));
    await userEvent.click(c.getByRole("button", { name: /تأیید و افزودن به سایت/ }));
    await waitFor(() => expect(calls.some((x) => x.endsWith("cad_c1/approve"))).toBe(true));
    await expect(calls.some((x) => x.endsWith("cad_c1/mounting"))).toBe(true);
    await expect(calls.some((x) => x === "PUT /v1/manage/catalogue/parts/cad_c1")).toBe(true);
  },
};

/** A shoulder (شانه) sits on the body like a closure and carries its own neck; approval needs both. */
export const ApproveShoulder: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("button", { name: /شانه: شانهٔ ۲۷/ }));
    await expect(await c.findByRole("heading", { name: /نشستن روی بدنه و گلوی شانه/ })).toBeInTheDocument();
    const approve = c.getByRole("button", { name: /تأیید و افزودن به سایت/ });
    await expect(approve).toBeDisabled();
    await userEvent.type(c.getByLabelText("قطر گلوی شانه (mm)"), "16");
    await waitFor(() => expect(approve).toBeEnabled());
    await userEvent.click(approve);
    await waitFor(() => expect(calls.some((x) => x.endsWith("cad_s1/approve"))).toBe(true));
    await expect(calls.some((x) => x.endsWith("cad_s1/mounting"))).toBe(true);
  },
};

/** Nozzles are built in; a pump is a type the operator defined. New types are added in «انواع قطعه». */
export const PartTypes: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(await c.findByRole("button", { name: /نازل: نازل چشم/ })).toBeInTheDocument();
    await userEvent.click(c.getByRole("button", { name: /پمپ: پمپ ۲۴/ }));
    await expect(await c.findByRole("heading", { name: /اتصال به بدنه/ })).toBeInTheDocument();
    await expect(c.getByRole("button", { name: "حذف پمپ" })).toBeDisabled();
    await userEvent.type(c.getByLabelText("نام نوع (فارسی)"), "قطره‌چکان");
    await userEvent.type(c.getByLabelText("شناسهٔ نوع (لاتین)"), "dropper");
    await userEvent.click(c.getByRole("button", { name: "افزودن نوع قطعه" }));
    await waitFor(() => expect(calls).toContain("PUT /v1/manage/catalogue/parts/kinds"));
  },
};

/** Deleting a part names the pages whose «محصول سه‌بعدی» block shows it, then deletes on confirmation. */
export const DeletePart: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("button", { name: /درب: درب فنری/ }));
    await userEvent.click(await c.findByRole("button", { name: "حذف درب فنری" }));
    const dialog = within(document.body);
    await expect(await dialog.findByText(/صفحهٔ اصلی/)).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "حذف قطعه" }));
    await waitFor(() => expect(calls).toContain("DELETE /v1/manage/catalogue/parts/cad_c1?base_revision_id=rev_1"));
  },
};

/** A part an assembly still seats is not deleted: the dialog names the assembly instead. */
export const DeleteBlocked: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("button", { name: /بدنه: بدنهٔ تیوب ۲۷/ }));
    await userEvent.click(await c.findByRole("button", { name: "حذف بدنهٔ تیوب ۲۷" }));
    const dialog = within(document.body);
    await expect(await dialog.findByText(/مونتاژ «درب فنری روی بدنه»/)).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "انصراف" }));
    await expect(calls.some((x) => x.startsWith("DELETE"))).toBe(false);
  },
};

/** An assembly opens in the form for editing; its id stays and the list is saved with the change. */
export const EditAssembly: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.click(await c.findByRole("button", { name: "ویرایش درب ساده روی بدنه" }));
    const fa = c.getByLabelText("نام مونتاژ (فارسی)");
    await expect(fa).toHaveValue("درب ساده روی بدنه");
    await expect(c.getByLabelText("شناسه (لاتین)")).toHaveAttribute("readonly");
    await userEvent.clear(fa);
    await userEvent.type(fa, "درب ساده ۲۷ روی بدنه");
    await userEvent.click(c.getByRole("button", { name: "ذخیرهٔ تغییرات مونتاژ" }));
    await waitFor(() => expect(calls).toContain("PUT /v1/manage/catalogue/parts/assemblies"));
  },
};

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import AiCredit, { type Credit } from "./AiCredit";

/**
 * The AI credit on the dashboard and on «ماژول‌ها و اعتبار»: the prepaid dollar balance, its state,
 * this month's use per tool and (full) the latest ledger rows. Only the vendor adds credit, so no buttons.
 */
const sample: Credit = {
  enforced: true,
  balanceUsd: 31.42,
  toppedUpUsd: 50,
  spentUsd: 18.58,
  monthSpentUsd: 6.2,
  warnBelowUsd: 5,
  state: "ok",
  byFeature: [
    { feature: "translate", label: "ترجمه", usd: 4.8, calls: 6 },
    { feature: "blog.draft", label: "پیش‌نویس مقاله", usd: 1.15, calls: 2 },
    { feature: "blog.cover", label: "تصویر شاخص", usd: 0.25, calls: 1 },
  ],
  recent: [
    { id: "3", kind: "usage", usd: -0.8, feature: "translate", model: "claude-opus-5-5", inputTokens: 120000, outputTokens: 16000, images: 0, note: null, at: "2026-12-08T07:00:00.000Z" },
    { id: "2", kind: "usage", usd: -0.25, feature: "blog.cover", model: "gpt-image-2", inputTokens: 0, outputTokens: 0, images: 1, note: null, at: "2026-12-07T15:00:00.000Z" },
    { id: "1", kind: "topup", usd: 50, feature: null, model: null, inputTokens: 0, outputTokens: 0, images: 0, note: "شارژ آذر", at: "2026-12-01T08:00:00.000Z" },
  ],
};

const meta = {
  title: "Console/AI credit",
  component: AiCredit,
  parameters: { layout: "padded" },
  args: { data: sample },
} satisfies Meta<typeof AiCredit>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Dashboard: Story = {
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await expect(c.getByText("کافی")).toBeInTheDocument();
    await expect(c.getByText("ترجمه")).toBeInTheDocument();
    await expect(c.queryByRole("button")).toBeNull();
  },
};

export const WithLedger: Story = {
  args: { full: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("شارژ آذر")).toBeInTheDocument();
  },
};

export const Low: Story = { args: { data: { ...sample, balanceUsd: 3.1, state: "low" } } };

export const Exhausted: Story = {
  args: { data: { ...sample, balanceUsd: -0.42, state: "exhausted" } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("alert")).toHaveTextContent("اعتبار تمام شده");
  },
};

export const Unlimited: Story = { args: { data: { ...sample, enforced: false, state: "unlimited", toppedUpUsd: 0, balanceUsd: -18.58 } } };

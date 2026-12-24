import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { Badge } from "./badge";
import { Card } from "./card";
import { LinkRow } from "./link-row";

const meta = {
  title: "UI/LinkRow",
  component: LinkRow,
  args: { href: "/leagues/l1", title: "Winter Singles" },
  render: (args) => (
    <Card title="Leagues">
      <ul className="divide-y divide-border">
        <LinkRow {...args} />
        <LinkRow href="/leagues/l2" title="Summer Doubles" />
      </ul>
    </Card>
  ),
} satisfies Meta<typeof LinkRow>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The link is named by the title alone, and a tap anywhere on the row lands on it, on its badge too. */
export const WithLinesAndBadge: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: {
    aside: <Badge tone="success">Started</Badge>,
    children: (
      <>
        <p>Singles · mixed</p>
        <p>1 Dec 2026 – 28 Feb 2027 · 8 in</p>
      </>
    ),
  },
  play: async ({ canvas }) => {
    const link = canvas.getByRole("link", { name: "Winter Singles" });
    const row = link.closest("li")!;
    const { left, right, top, bottom, height } = row.getBoundingClientRect();
    await expect(height).toBeGreaterThanOrEqual(44);
    for (const x of [left + 4, (left + right) / 2, right - 4, canvas.getByText("Started").getBoundingClientRect().left + 4]) {
      await expect(link.contains(document.elementFromPoint(x, (top + bottom) / 2))).toBe(true);
    }
  },
};

/** A title alone is still 44px high. */
export const TitleOnly: Story = {
  play: async ({ canvas }) => {
    const row = canvas.getByRole("link", { name: "Winter Singles" }).closest("li")!;
    await expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  },
};

/** A row to act on says what to do, in the link's name too. */
export const WithAction: Story = {
  args: { title: "Nia Brooks v Ella Grant", action: "Settle" },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Nia Brooks v Ella Grant Settle" })).toBeVisible();
  },
};

/** Long names wrap, and never run under the badge or the arrow. */
export const LongName: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: {
    title: "The Maximiliana Featherstonehaugh Memorial Midwinter Mixed Doubles League",
    aside: <Badge tone="warning">12 asking</Badge>,
    children: <p>Doubles · mixed</p>,
  },
};

/** From the keyboard, the ring goes round the whole row. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab();
    const link = canvas.getByRole("link", { name: "Winter Singles" });
    await expect(link).toHaveFocus();
    await expect(getComputedStyle(link, "::after").outlineStyle).toBe("solid");
  },
};

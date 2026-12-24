import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { PageTitle } from "@/components/shell/page-title";
import { Versus, VersusTitle } from "./versus";

const meta = {
  title: "UI/Versus",
  component: Versus,
  args: { sides: ["Ann Lee & Bob Ray", "Cat Moss & Dan Hill"] },
} satisfies Meta<typeof Versus>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Each side has a line of its own, however much room there is, and both names start on one edge. */
export const Sides: Story = {
  play: async ({ canvas }) => {
    const [first, second] = ["Ann Lee & Bob Ray", "Cat Moss & Dan Hill"].map((side) => canvas.getByText(side).getBoundingClientRect());
    await expect(second.top).toBeGreaterThanOrEqual(first.bottom);
    await expect(second.left).toBe(first.left);
  },
};

/** A side that takes two lines: the ball stays where the two meet. */
export const LongNames: Story = {
  args: { sides: ["Ann Lee & Bob Ray", "Maximiliana Featherstonehaugh & Bartholomew Cholmondeley"] },
  render: (args) => (
    <p className="w-60">
      <Versus {...args} />
    </p>
  ),
  play: async ({ canvas }) => {
    const [ball, second] = ["v", "Maximiliana Featherstonehaugh & Bartholomew Cholmondeley"].map((words) =>
      canvas.getByText(words).getBoundingClientRect(),
    );
    await expect(second.height).toBeGreaterThan(ball.height * 1.5);
    await expect(Math.abs((ball.top + ball.bottom) / 2 - second.top)).toBeLessThan(1);
  },
};

/** Singles on your own list: only who you play. */
export const NobodyFirst: Story = { args: { sides: [null, "Dev Shah"] } };

/** A game's page: the ball on a line between the two, and still one title to a screen reader. */
export const Title: Story = {
  render: ({ sides: [first, second] }) => (
    <PageTitle>
      <VersusTitle sides={[String(first), String(second)]} />
    </PageTitle>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Ann Lee & Bob Ray v Cat Moss & Dan Hill" })).toBeVisible();
    const [first, ball, second] = ["Ann Lee & Bob Ray", "v", "Cat Moss & Dan Hill"].map((words) =>
      canvas.getByText(words).getBoundingClientRect(),
    );
    await expect(ball.top).toBeGreaterThanOrEqual(first.bottom);
    await expect(second.top).toBeGreaterThanOrEqual(ball.bottom);
  },
};

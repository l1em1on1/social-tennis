import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { LevelRatingForm } from "./level-rating-form";

const meta = {
  title: "Forms/LevelRatingForm",
  component: LevelRatingForm,
  args: {
    member: {
      clubId: "00000000-0000-4000-8000-0000000000a1",
      playerId: "00000000-0000-4000-8000-0000000000b1",
      name: "Alex Morgan",
      level: 3,
      rating: 12,
    },
  },
} satisfies Meta<typeof LevelRatingForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club manager's sheet on Manage (#15): the member's Level in this Club (#340) and Rating as they are, each saying what it's for. */
export const Given: Story = {
  play: async ({ canvas, userEvent }) => {
    const level = canvas.getByLabelText("Level");
    await expect(level).toHaveValue("3");
    await expect(canvas.getByText(/5 is the strongest/)).toBeVisible();
    const rating = canvas.getByLabelText("Rating");
    await expect(rating).toHaveValue(12);
    await userEvent.selectOptions(level, "5");
    await userEvent.clear(rating);
    await userEvent.type(rating, "40");
    await expect(rating).toHaveValue(40);
    await expect(canvas.getByRole("button", { name: "Save Alex Morgan's level and rating" })).toBeEnabled();
  },
};

/** Someone new: no Level yet, and the Rating everyone starts at. */
export const NotGivenYet: Story = {
  args: {
    member: {
      clubId: "00000000-0000-4000-8000-0000000000a1",
      playerId: "00000000-0000-4000-8000-0000000000b2",
      name: "Sam Lee",
      level: null,
      rating: 1,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Level")).toHaveValue("");
    await expect(canvas.getByLabelText("Rating")).toHaveValue(1);
  },
};

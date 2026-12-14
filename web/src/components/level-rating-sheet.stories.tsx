import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { LevelRatingButton, LevelRatingSheet } from "./level-rating-sheet";

const CLUB = "00000000-0000-4000-8000-0000000000a1";
const ALEX = {
  clubId: CLUB,
  playerId: "00000000-0000-4000-8000-0000000000c1",
  name: "Alex Morgan",
  level: 3,
  rating: 12,
  workedOutRating: 1_842,
};
const SAM = {
  clubId: CLUB,
  playerId: "00000000-0000-4000-8000-0000000000c2",
  name: "Sam Lee",
  level: null,
  rating: 1,
  workedOutRating: null,
};

const meta = {
  title: "Forms/LevelRatingSheet",
  component: LevelRatingSheet,
  args: {
    view: "",
    children: (
      <ul>
        {[ALEX, SAM].map((member) => (
          <li key={member.playerId} className="flex items-center gap-2">
            <span className="flex-1">{member.name}</span>
            <LevelRatingButton member={member} />
          </li>
        ))}
      </ul>
    ),
  },
} satisfies Meta<typeof LevelRatingSheet>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A Club's members: one sheet, which each member's pencil opens with theirs. */
export const OneSheetForEveryone: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "Level and rating for Alex Morgan" }));
    const alex = page.getByRole("dialog", { name: "Alex Morgan's level and rating" });
    await expect(within(alex).getByLabelText("Level")).toHaveValue("3");
    await expect(within(alex).getByLabelText("Rating")).toHaveValue(12);
    await expect(within(alex).getAllByRole("definition")[0]).toHaveTextContent(/^1,842$/);
    await userEvent.click(within(alex).getByRole("button", { name: "Close" }));

    await userEvent.click(canvas.getByRole("button", { name: "Level and rating for Sam Lee" }));
    const sam = page.getByRole("dialog", { name: "Sam Lee's level and rating" });
    await expect(within(sam).getByLabelText("Level")).toHaveValue("");
    await expect(within(sam).getByLabelText("Rating")).toHaveValue(1);
    await expect(within(sam).getAllByRole("definition")[0]).toHaveTextContent(/^Not worked out yet$/);
  },
};

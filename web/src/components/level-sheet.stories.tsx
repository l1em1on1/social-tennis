import { closeWord } from "@/words/controls";
import { levelWords } from "@/words/members";
import { memberSearchWords } from "@/words/member-search";
import { clubRatingsWords } from "@/words/club-ratings";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { LevelButton, LevelSheet } from "./level-sheet";

const CLUB = "00000000-0000-4000-8000-0000000000a1";
const ALEX = {
  clubId: CLUB,
  playerId: "00000000-0000-4000-8000-0000000000c1",
  name: "Alex Morgan",
  level: 3,
  doublesRating: 1_542,
  singlesRating: 1_488,
};
const SAM = {
  clubId: CLUB,
  playerId: "00000000-0000-4000-8000-0000000000c2",
  name: "Sam Lee",
  level: null,
  doublesRating: null,
  singlesRating: null,
};

const meta = {
  title: "Forms/LevelSheet",
  component: LevelSheet,
  args: {
    view: "",
    children: (
      <ul>
        {[ALEX, SAM].map((member) => (
          <li key={member.playerId} className="flex items-center gap-2">
            <span className="flex-1">{member.name}</span>
            <LevelButton member={member} />
          </li>
        ))}
      </ul>
    ),
  },
} satisfies Meta<typeof LevelSheet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OneSheetForEveryone: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: levelWords.open("Alex Morgan") }));
    const alex = page.getByRole("dialog", { name: levelWords.title("Alex Morgan") });
    await expect(within(alex).getByLabelText(memberSearchWords.level)).toHaveValue("3");
    await expect(within(alex).getAllByRole("definition")[0]).toHaveTextContent(/^1,542$/);
    await userEvent.click(within(alex).getByRole("button", { name: closeWord }));

    await userEvent.click(canvas.getByRole("button", { name: levelWords.open("Sam Lee") }));
    const sam = page.getByRole("dialog", { name: levelWords.title("Sam Lee") });
    await expect(within(sam).getByLabelText(memberSearchWords.level)).toHaveValue("");
    await expect(within(sam).getAllByRole("definition")[0]).toHaveTextContent(clubRatingsWords.pending);
  },
};

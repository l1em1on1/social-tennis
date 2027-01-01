import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { adminWords } from "@/words/admin";
import { uploadWords } from "@/words/past-upload";
import { ClubsCard } from "./clubs-card";

const LONG = "Little Wickham and District Lawn Tennis Club";

const meta = {
  title: "Admin/ClubsCard",
  component: ClubsCard,
  args: {
    clubs: [
      { id: "00000000-0000-4000-8000-000000000001", name: "Riverside Tennis Club" },
      { id: "00000000-0000-4000-8000-000000000002", name: LONG },
    ],
  },
} satisfies Meta<typeof ClubsCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Only icons, so each says what it does, and for which club, to a screen reader and on hover. */
export const Clubs: Story = {
  play: async ({ canvas }) => {
    const actions = [
      canvas.getByRole("button", { name: adminWords.recalculate + adminWords.forClub(LONG) }),
      canvas.getByRole("link", { name: uploadWords.title + adminWords.of(LONG) }),
      canvas.getByRole("button", { name: adminWords.renameClub(LONG) }),
    ];
    const tops = actions.map((action) => action.getBoundingClientRect().top);
    await expect(new Set(tops).size).toBe(1);
    for (const action of actions) {
      await expect(action.title).toBe(action.getAttribute("aria-label"));
      await expect(action.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
    }
  },
};

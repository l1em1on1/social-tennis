import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { HeldUpBanner } from "./held-up-banner";

const meta = {
  title: "Ladder/HeldUpBanner",
  component: HeldUpBanner,
  args: {
    stageNumber: 1,
    endDate: "2026-11-30",
    unscored: [
      { gameId: "g1", label: "Josh Lee v Ravi Rao" },
      { gameId: "g2", label: "Dev Shah v Liam Moss" },
    ],
    ties: [{ division: 2, teamIds: ["t1", "t2"], names: ["Omar Ali", "Tom Reid"] }],
  },
} satisfies Meta<typeof HeldUpBanner>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Past its deadline with Games unscored and a tie: each is named. */
export const WaitingOnTheManager: Story = {
  play: async ({ canvas }) => {
    const banner = canvas.getByRole("region", { name: "Stage held up" });
    await expect(banner).toHaveTextContent("Stage 1 ended on 30 Nov 2026 and is held up");
    await expect(
      within(banner)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["No score yet: Josh Lee v Ravi Rao", "No score yet: Dev Shah v Liam Moss", "A tie in Division 2: Omar Ali, Tom Reid"]);
  },
};

/** A doubles partner leaves at the close (#21 part 4): the Stage waits for the new partner, named by Team. */
export const WaitingOnANewPartner: Story = {
  args: { unscored: [], ties: [], partnersLeaving: [{ teamId: "t3", name: "Ann Lee & Bob Ray" }] },
  play: async ({ canvas }) => {
    const banner = canvas.getByRole("region", { name: "Stage held up" });
    await expect(banner).toHaveTextContent("Stage 1 ended on 30 Nov 2026 and is held up");
    await expect(within(banner).getByRole("listitem")).toHaveTextContent("A new partner for Ann Lee & Bob Ray");
  },
};

/** Everything settled: it only waits for the Manager to close it. */
export const ReadyToClose: Story = {
  args: { unscored: [], ties: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Stage held up" })).toHaveTextContent(
      "Everything is settled: the manager closes it next.",
    );
  },
};

/** A middle Division of four ranked 1, 1, 3, 3: a tie for who goes up and one for who goes down (#216 review). */
export const TwoTiesInOneDivision: Story = {
  args: {
    unscored: [],
    ties: [
      { division: 2, teamIds: ["t1", "t2"], names: ["Omar Ali", "Tom Reid"] },
      { division: 2, teamIds: ["t3", "t4"], names: ["Josh Lee", "Ravi Rao"] },
    ],
  },
  play: async ({ canvas }) => {
    const banner = canvas.getByRole("region", { name: "Stage held up" });
    await expect(
      within(banner)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["A tie in Division 2: Omar Ali, Tom Reid", "A tie in Division 2: Josh Lee, Ravi Rao"]);
  },
};

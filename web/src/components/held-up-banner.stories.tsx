import { ladderWords } from "@/words/ladder";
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

export const WaitingOnTheManager: Story = {
  play: async ({ canvas }) => {
    const banner = canvas.getByRole("region", { name: ladderWords.held });
    await expect(banner).toHaveTextContent("Stage 1 ended on 30 Nov 2026 and is held up");
    await expect(
      within(banner)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["No score yet: Josh Lee v Ravi Rao", "No score yet: Dev Shah v Liam Moss", "A tie in Division 2: Omar Ali, Tom Reid"]);
  },
};

export const WaitingOnANewPartner: Story = {
  args: { unscored: [], ties: [], partnersLeaving: [{ teamId: "t3", name: "Ann Lee & Bob Ray" }] },
  play: async ({ canvas }) => {
    const banner = canvas.getByRole("region", { name: ladderWords.held });
    await expect(banner).toHaveTextContent("Stage 1 ended on 30 Nov 2026 and is held up");
    await expect(within(banner).getByRole("listitem")).toHaveTextContent("A new partner for Ann Lee & Bob Ray");
  },
};

export const WaitingOnAQueriedScore: Story = {
  args: { unscored: [], ties: [], queried: [{ gameId: "g3", label: "Josh Lee v Ravi Rao" }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("listitem")).toHaveTextContent("Score not agreed: Josh Lee v Ravi Rao");
  },
};

export const ReadyToClose: Story = {
  args: { unscored: [], ties: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: ladderWords.held })).toHaveTextContent(ladderWords.settled);
  },
};

export const TwoTiesInOneDivision: Story = {
  args: {
    unscored: [],
    ties: [
      { division: 2, teamIds: ["t1", "t2"], names: ["Omar Ali", "Tom Reid"] },
      { division: 2, teamIds: ["t3", "t4"], names: ["Josh Lee", "Ravi Rao"] },
    ],
  },
  play: async ({ canvas }) => {
    const banner = canvas.getByRole("region", { name: ladderWords.held });
    await expect(
      within(banner)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["A tie in Division 2: Omar Ali, Tom Reid", "A tie in Division 2: Josh Lee, Ravi Rao"]);
  },
};

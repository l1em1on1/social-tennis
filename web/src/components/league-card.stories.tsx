import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { LeagueCard } from "./league-card";
import { RUNNING_LEAGUE } from "./league-story-data";

const meta = {
  title: "League/LeagueCard",
  component: LeagueCard,
  args: { league: RUNNING_LEAGUE, playerId: "00000000-0000-4000-8000-000000000003" },
} satisfies Meta<typeof LeagueCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Under way: the Division, who they play and by when; the ladder is the main button, and leaving is last. */
export const Playing: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    const card = canvas.getByRole("region", { name: "Winter Singles" });
    await expect(card).toHaveTextContent("Division 2");
    await expect(card).toHaveTextContent("You play Omar Ali by 31 Dec 2026.");
    const ladder = canvas.getByRole("link", { name: "Open the ladder of Winter Singles" });
    const leave = canvas.getByRole("button", { name: "Ask to leave" });
    await expect(ladder.compareDocumentPosition(leave)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // How it's played is on the ladder's page.
    await expect(card).not.toHaveTextContent("Divisional");
  },
};

/** Doubles: the partner, and each other Team by both names. */
export const Doubles: Story = {
  args: {
    league: {
      ...RUNNING_LEAGUE,
      name: "Winter Doubles",
      type: "DoublesMix",
      partnerName: "Sam Cole",
      place: {
        division: 1,
        opponents: [
          { teamId: "t2", names: ["Omar Ali", "Bea Moss"] },
          { teamId: "t3", names: ["Jo Bell", "Kit Lane"] },
        ],
      },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent(
      "You play Omar Ali & Bea Moss and Jo Bell & Kit Lane, once each, by 31 Dec 2026.",
    );
    await expect(canvas.getByRole("region")).toHaveTextContent("Partner: Sam Cole");
  },
};

/** Foursomes: three games with and against the same three Players, not one against each. */
export const Foursomes: Story = {
  args: {
    league: {
      ...RUNNING_LEAGUE,
      name: "Thursday Foursomes",
      type: "Foursomes",
      place: {
        division: 1,
        opponents: [
          { teamId: "t2", names: ["Omar Ali"] },
          { teamId: "t3", names: ["Jo Bell"] },
          { teamId: "t4", names: ["Kit Lane"] },
        ],
      },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent(
      "You play 3 games with and against Omar Ali, Jo Bell and Kit Lane by 31 Dec 2026.",
    );
  },
};

/** Asked to leave: Take back is as quiet as asking was. */
export const AskedToLeave: Story = {
  args: { league: { ...RUNNING_LEAGUE, withdrawal: { status: "Pending", requestedAt: "2026-12-10T09:00:00Z", decidedAt: null } } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Asked to leave")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Take back the request to leave Winter Singles" })).toBeVisible();
  },
};

/** Before the start there's no ladder, but the League's page says who runs it and how it's played. */
export const NotStarted: Story = {
  args: { league: { ...RUNNING_LEAGUE, stage: null, place: null } },
  play: async ({ canvas }) => {
    const card = canvas.getByRole("region");
    await expect(card).toHaveTextContent("Joined");
    await expect(card).toHaveTextContent("8 players so far. The ladder shows up once the manager starts the league.");
    await expect(canvas.getByRole("link", { name: "See the league: Winter Singles" })).toBeVisible();
    await expect(canvas.queryByRole("link", { name: /ladder/ })).toBeNull();
  },
};

/** In without a partner, and someone has asked to join with them: either of the two can take it back. */
export const NamedAsPartner: Story = {
  args: {
    league: {
      ...RUNNING_LEAGUE,
      name: "Winter Doubles",
      type: "DoublesMix",
      place: null,
      partnerRequest: { playerId: "00000000-0000-4000-8000-000000000009", name: "Sam Cole", requestedAt: "2026-12-10T09:00:00Z" },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("No partner yet: the manager pairs you up.");
    await expect(canvas.getByRole("region")).toHaveTextContent("Sam Cole asked to join with you as partners on 10 Dec 2026.");
    await expect(canvas.getByRole("button", { name: "Take back Sam Cole's request to join Winter Doubles with you" })).toBeVisible();
  },
};

/** Started without them. */
export const OffTheLadder: Story = {
  args: { league: { ...RUNNING_LEAGUE, place: null } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Not on the ladder")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Ask to leave" })).toBeNull();
  },
};

/** Over: it says so, and asks nobody to play. */
export const Ended: Story = {
  args: { league: { ...RUNNING_LEAGUE, ended: true } },
  play: async ({ canvas }) => {
    const card = canvas.getByRole("region");
    await expect(card).toHaveTextContent("That's a wrap: the league's over. You finished in Division 2.");
    await expect(card).not.toHaveTextContent("You play");
    await expect(canvas.getByRole("link", { name: "Open the ladder of Winter Singles" })).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** They've left: that's where they stand, with nobody to play. */
export const Withdrawn: Story = {
  args: {
    league: {
      ...RUNNING_LEAGUE,
      withdrawal: { status: "Accepted", requestedAt: "2026-12-10T09:00:00Z", decidedAt: "2026-12-11T18:00:00Z" },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region")).toHaveTextContent("You left this league on 11 Dec 2026.");
    await expect(canvas.getByRole("region")).not.toHaveTextContent("You play");
  },
};

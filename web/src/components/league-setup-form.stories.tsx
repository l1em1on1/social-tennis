import { ladderWords } from "@/words/ladder";
import { leagueSetupWords, STANDINGS_MODES } from "@/words/league-setup";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { leagueNotices } from "@/words/league-notices";
import { queryOf } from "@/lib/__mocks__/landed";
import { createLeague } from "@/lib/actions/leagues";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { LeagueSetupForm } from "./league-setup-form";

const meta = {
  title: "Forms/LeagueSetupForm",
  component: LeagueSetupForm,
  // A fixed "today", so the date defaults don't change the snapshot.
  args: { clubId: "00000000-0000-4000-8000-000000000001", today: "2026-11-19" },
} satisfies Meta<typeof LeagueSetupForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Refused: Story = {
  beforeEach: () =>
    scriptApi({
      "POST /clubs/{clubId}/leagues": {
        status: 400,
        body: {
          errors: {},
          codes: {
            name: [{ code: "name-too-long", limit: 200 }],
            endDate: [{ code: "league-ends-too-soon" }],
          },
        },
      },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(leagueSetupWords.name), "Winter Ladder");
    // The browser's own check needs every required field before the action runs.
    await userEvent.type(canvas.getByLabelText(leagueSetupWords.ends), "2027-03-31");
    await userEvent.click(canvas.getByRole("radio", { name: leagueSetupWords.bestOfThree }));
    await userEvent.click(canvas.getByRole("checkbox", { name: new RegExp(leagueSetupWords.subs) }));
    await userEvent.click(canvas.getByRole("button", { name: leagueSetupWords.create }));
    await canvas.findByText(leagueSetupWords.failed);
    await expect(canvas.getByLabelText(leagueSetupWords.name)).toHaveAccessibleDescription(/A name can be at most 200 characters\./);
    await expect(canvas.getByRole("radio", { name: leagueSetupWords.bestOfThree })).toBeChecked();
    await expect(canvas.getByRole("checkbox", { name: new RegExp(leagueSetupWords.subs) })).not.toBeChecked();
  },
};

const CREATED = "00000000-0000-4000-8000-000000000002";

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  const notice = typeof landed === "string" ? leagueNotices.read(queryOf(landed)) : undefined;
  return notice?.code === "created" ? <p role="status">{notice.words("Winter Ladder")}</p> : null;
}

export const Created: Story = {
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <LeagueSetupForm {...args} />
    </div>
  ),
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/leagues": { status: 201, body: { id: CREATED, name: "Winter Ladder" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(leagueSetupWords.name), "Winter Ladder");
    await userEvent.type(canvas.getByLabelText(leagueSetupWords.ends), "2027-03-31");
    await userEvent.click(canvas.getByRole("button", { name: leagueSetupWords.create }));
    await expect(await canvas.findByText(/^All set!/)).toHaveTextContent(
      /^All set! Winter Ladder is ready\. Players at the club can ask to join it now, or you can add them below\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`/manage/leagues/${CREATED}?notice=league.created`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const AsksForConfirming: Story = {
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/leagues": { status: 201, body: { id: CREATED, name: "Winter Ladder" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(leagueSetupWords.name), "Winter Ladder");
    await userEvent.type(canvas.getByLabelText(leagueSetupWords.ends), "2027-03-31");
    await userEvent.click(canvas.getByRole("checkbox", { name: (name) => name.startsWith(ladderWords.confirm) }));
    await userEvent.click(canvas.getByRole("button", { name: leagueSetupWords.create }));
    await waitFor(() =>
      expect(apiCall).toHaveBeenCalledWith(
        "POST",
        "/clubs/{clubId}/leagues",
        expect.objectContaining({ body: expect.objectContaining({ confirmScores: true }) }),
      ),
    );
  },
};

/**
 * The API never sends one for a new League (ADR-0042). With no page to land on,
 * it's the error page's, rather than a press that seems to do nothing. Called
 * as the form would.
 */
export const Conflict: Story = {
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/leagues": { status: 409, body: { type: "something-new" } } }),
  play: async ({ args }) => {
    const form = new FormData();
    const fields = {
      clubId: args.clubId,
      name: "Winter Ladder",
      type: "SinglesMixed",
      structure: "Divisional",
      startDate: "2026-12-01",
      endDate: "2027-03-31",
      stageCount: "4",
      stageUnit: "Weeks",
      gamesPerSet: "6",
      setsPerGame: "1",
    };
    for (const [name, value] of Object.entries(fields)) form.set(name, value);
    await expect(createLeague({ errors: {} }, form)).rejects.toThrow(`POST /clubs/${args.clubId}/leagues failed with 409`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const BonusPoints: Story = {
  play: async ({ canvas, userEvent }) => {
    const standings = canvas.getByRole("group", { name: leagueSetupWords.standings });
    await expect(canvas.getByRole("radio", { name: STANDINGS_MODES[0].label })).toBeChecked();
    await userEvent.click(canvas.getByText(STANDINGS_MODES[1].label));
    await expect(canvas.getByRole("radio", { name: STANDINGS_MODES[1].label })).toBeChecked();
    await expect(standings).toHaveAccessibleDescription(STANDINGS_MODES[1].rule);
    await userEvent.selectOptions(canvas.getByLabelText(leagueSetupWords.type), "Foursomes");
    await expect(canvas.queryByRole("group", { name: leagueSetupWords.standings })).toBeNull();
  },
};

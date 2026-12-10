import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked } from "storybook/test";
import { leagueNotices } from "@/app/(app)/manage/leagues/[leagueId]/notices";
import { createLeague } from "@/lib/actions";
import { scriptApi } from "@/lib/api/__mocks__/scripted";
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

/** The API refused it: the messages sit next to the fields they name, with a summary on top. */
export const Refused: Story = {
  beforeEach: () =>
    scriptApi({
      "POST /clubs/{clubId}/leagues": {
        status: 400,
        body: {
          errors: {
            name: ["A League in this Club already has that name."],
            endDate: ["The League must end after it starts."],
          },
        },
      },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Winter Ladder");
    // The browser's own check needs every required field before the action runs.
    await userEvent.type(canvas.getByLabelText("Ends"), "2027-03-31");
    await userEvent.click(canvas.getByRole("button", { name: "Create League" }));
    await canvas.findByText("That league wasn't created");
  },
};

const CREATED = "00000000-0000-4000-8000-000000000002";

/** Where the real `createLeague` landed (#288, ADR-0042): the new League's page, reading the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  const notice =
    typeof landed === "string" ? leagueNotices.read(Object.fromEntries(new URL(landed, "http://localhost").searchParams)) : undefined;
  return notice?.code === "created" ? <p role="status">{notice.words("Winter Ladder")}</p> : null;
}

/**
 * Created: the whole app refreshes, then the new League's page, by the id the API gave it, says it's ready. That page is
 * snapshotted from e2e, so this takes no snapshot.
 */
export const Created: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <LeagueSetupForm {...args} />
    </div>
  ),
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/leagues": { status: 201, body: { id: CREATED, name: "Winter Ladder" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Winter Ladder");
    await userEvent.type(canvas.getByLabelText("Ends"), "2027-03-31");
    await userEvent.click(canvas.getByRole("button", { name: "Create League" }));
    await expect(await canvas.findByText(/^All set!/)).toHaveTextContent(
      /^All set! Winter Ladder is ready\. Players at the club can ask to join it now, or you can add them below\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`/manage/leagues/${CREATED}?notice=league.created`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/**
 * A conflict, which the API never sends for a new League (#288, ADR-0042): with no page to land on but the one its
 * answer would name, it's the error page's, rather than a press that seems to do nothing. Called as the form would.
 */
export const Conflict: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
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

/** Standings (#214): Standard unless Bonus points is picked, which says how it counts; Foursomes has no choice. */
export const BonusPoints: Story = {
  play: async ({ canvas, userEvent }) => {
    const standings = canvas.getByRole("group", { name: "Standings" });
    await expect(canvas.getByRole("radio", { name: "Standard" })).toBeChecked();
    await userEvent.click(canvas.getByText("Bonus points"));
    await expect(canvas.getByRole("radio", { name: "Bonus points" })).toBeChecked();
    await expect(standings).toHaveAccessibleDescription(/^A point a win, a point a game played and one more for playing them all/);
    await userEvent.selectOptions(canvas.getByLabelText("Type"), "Foursomes");
    await expect(canvas.queryByRole("group", { name: "Standings" })).toBeNull();
  },
};

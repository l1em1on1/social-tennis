import { pickWords } from "@/words/controls";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { leagueNotices } from "@/words/league-notices";
import { leagueStartWords, startNotices } from "@/words/league-start";
import { ErrorState } from "@/components/ui/states";
import { queryOf } from "@/lib/__mocks__/landed";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { LeagueStartForm } from "./league-start-form";
import type { StartCompetitor } from "./use-starting-ladder";

const id = (n: number): string => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const names = ["Tom Reid", "Omar Ali", "Josh Lee", "Ravi Rao", "Gus Ward", "Dev Shah", "Liam Moss", "Nate Cole", "Ben Hart", "Kit Moore"];
const singles = (count: number): StartCompetitor[] =>
  names.slice(0, count).map((name, index) => ({ teamId: id(index + 1), names: [name] }));

const meta = {
  title: "Forms/LeagueStartForm",
  component: LeagueStartForm,
  args: {
    leagueId: "00000000-0000-4000-8000-000000000001",
    // Ten Teams in Divisions of about 4: the API proposes 3, 3 and 4.
    competitors: singles(10),
    divisions: [3, 3, 4],
    unpaired: [],
    waitingRequestCount: 0,
    firstStage: { startDate: "2026-12-01", endDate: "2026-12-31" },
  },
} satisfies Meta<typeof LeagueStartForm>;
export default meta;
type Story = StoryObj<typeof meta>;

type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const division = (canvas: Canvas, n: number): HTMLElement[] =>
  within(canvas.getByRole("list", { name: `Division ${n}` })).getAllByRole("listitem");

const namesIn = (canvas: Canvas, n: number): (string | undefined)[] =>
  division(canvas, n).map((row) => row.querySelector(".sr-only")?.textContent?.replace(/, place \d+$/, ""));

const toggle = (canvas: Canvas, name: string): HTMLElement => canvas.getByRole("button", { name: new RegExp(`^${name}, place \\d`) });

export const Proposed: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect([1, 2, 3].map((n) => division(canvas, n).length)).toEqual([3, 3, 4]);
    await expect(canvas.getByRole("heading", { name: /Division 3 · 4 Teams · 6 Games/ })).toBeVisible();
  },
};

export const LineMoved: Story = {
  play: async ({ canvas, userEvent }) => {
    // Division 2 has 3, so it can give one: 4, 2 and 4.
    const down = canvas.getByRole("button", { name: "Move the line between Division 1 and 2 down" });
    await userEvent.click(down);
    await expect(down).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "Move the line between Division 1 and 2 up" })).toHaveFocus();
    await expect([1, 2, 3].map((n) => division(canvas, n).length)).toEqual([4, 2, 4]);
    await expect(canvas.getByRole("status")).toHaveTextContent("Division 1 now has 4, Division 2 has 2.");
  },
};

export const Reordered: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.fewer }));
    await expect([1, 2].map((n) => division(canvas, n).length)).toEqual([5, 5]);
    await expect(canvas.getByRole("status")).toHaveTextContent("2 Divisions: 5, 5.");
    await userEvent.click(toggle(canvas, "Dev Shah"));
    await userEvent.click(toggle(canvas, "Gus Ward"));
    await waitFor(() => expect(namesIn(canvas, 1)).toEqual(["Tom Reid", "Omar Ali", "Josh Lee", "Ravi Rao", "Dev Shah"]));
    await expect(namesIn(canvas, 2)[0]).toBe("Gus Ward");
    await expect(toggle(canvas, "Dev Shah")).toHaveFocus();
    await expect(canvas.getByRole("status")).toHaveTextContent("Dev Shah moved up to place 5, Division 1.");
  },
};

export const DragTheWholeRow: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: /^Move Tom Reid/ })).toBeNull();
    await expect(canvas.getByText(leagueStartWords.sort)).toBeVisible();
    const tom = toggle(canvas, "Tom Reid");
    await expect(tom).toHaveAttribute("aria-pressed", "false");
    await waitFor(() =>
      expect([tom.getAttribute("role"), tom.getAttribute("tabindex"), tom.getAttribute("aria-roledescription")]).toEqual([
        null,
        null,
        null,
      ]),
    );
    await expect(getComputedStyle(tom).touchAction).toBe("auto");
    await expect(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Tom Reid") })).toBeVisible();
  },
};

export const TapToMove: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(toggle(canvas, "Omar Ali"));
    await expect(toggle(canvas, "Omar Ali")).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("status")).toHaveTextContent("Omar Ali picked, at place 2. Now tap where they go.");
    await expect(canvas.getByRole("button", { name: pickWords.cancel })).toBeVisible();
    await userEvent.click(toggle(canvas, "Gus Ward"));
    await waitFor(() => expect(namesIn(canvas, 2)).toEqual(["Gus Ward", "Omar Ali", "Dev Shah"]));
    await expect(namesIn(canvas, 1)).toEqual(["Tom Reid", "Josh Lee", "Ravi Rao"]);
    await expect(toggle(canvas, "Omar Ali")).toHaveFocus();
    await expect(toggle(canvas, "Omar Ali")).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByRole("status")).toHaveTextContent("Omar Ali moved down to place 5, Division 2.");
    await expect(canvas.queryByRole("button", { name: pickWords.cancel })).toBeNull();
  },
};

export const Unpicked: Story = {
  play: async ({ canvas, userEvent }) => {
    const tom = toggle(canvas, "Tom Reid");
    await userEvent.click(tom);
    await userEvent.click(tom);
    await expect(tom).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByRole("status")).toHaveTextContent(pickWords.nothing);
    await userEvent.click(tom);
    await userEvent.keyboard("{Escape}");
    await expect(tom).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(tom);
    await userEvent.click(canvas.getByRole("button", { name: pickWords.cancel }));
    await expect(tom).toHaveAttribute("aria-pressed", "false");
    await expect(tom).toHaveFocus();
    await expect(namesIn(canvas, 1)[0]).toBe("Tom Reid");
  },
};

export const LeaveOutPicked: Story = {
  args: { competitors: singles(6), divisions: [3, 3] },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(toggle(canvas, "Omar Ali"));
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Omar Ali") }));
    await expect(canvas.queryByRole("button", { name: pickWords.cancel })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.restoreNamed("Omar Ali") }));
    await expect(toggle(canvas, "Omar Ali")).toHaveAttribute("aria-pressed", "false");
    await expect(toggle(canvas, "Omar Ali")).toHaveFocus();
    await expect(namesIn(canvas, 2).at(-1)).toBe("Omar Ali");
  },
};

export const LeftOut: Story = {
  args: { competitors: singles(6), divisions: [3, 3] },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Tom Reid") }));
    await expect([1, 2].map((n) => division(canvas, n).length)).toEqual([2, 3]);
    await expect(within(canvas.getByRole("list", { name: leagueStartWords.leftOut })).getByRole("listitem")).toHaveTextContent("Tom Reid");
    // Its row left the ladder; focus follows it to Put back, and back again.
    await expect(canvas.getByRole("button", { name: leagueStartWords.restoreNamed("Tom Reid") })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.restoreNamed("Tom Reid") }));
    await expect(toggle(canvas, "Tom Reid")).toHaveFocus();
  },
};

export const DoublesWithUnpaired: Story = {
  args: {
    competitors: [
      { teamId: id(1), names: ["Alex Morgan", "Jo Bennett"] },
      { teamId: id(2), names: ["Priya Shah", "Sam Morgan"] },
    ],
    divisions: [2],
    unpaired: [
      { playerId: id(20), name: "Chris Lee" },
      { playerId: id(21), name: "Dana Price" },
    ],
    waitingRequestCount: 2,
  },
};

export const TooFew: Story = {
  args: { competitors: singles(3), divisions: [3] },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Tom Reid") }));
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Omar Ali") }));
    await expect(canvas.getByRole("button", { name: leagueStartWords.submit })).toBeDisabled();
    // Too few for a Division, the one left on the ladder is still there to act on.
    await expect(within(canvas.getByRole("list", { name: leagueStartWords.onLadder })).getByRole("listitem")).toHaveTextContent("Josh Lee");
    await expect(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Josh Lee") })).toBeVisible();
    // Put back onto a ladder still too short for a Division, focus stays on that Team.
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Josh Lee") }));
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.restoreNamed("Josh Lee") }));
    await expect(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Josh Lee") })).toHaveFocus();
  },
};

export const Foursomes: Story = {
  args: { foursomes: true, divisions: [4, 4] },
  play: async ({ canvas, userEvent }) => {
    await expect([1, 2].map((n) => division(canvas, n).length)).toEqual([4, 4]);
    await expect(canvas.getByRole("heading", { name: /Division 1 · 4 Players · 3 Games/ })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: leagueStartWords.more })).toBeNull();
    await expect(canvas.queryByRole("button", { name: leagueStartWords.lineUp(0) })).toBeNull();
    await expect(canvas.queryByRole("button", { name: leagueStartWords.lineDown(0) })).toBeNull();
    await expect(canvas.queryByRole("button", { name: /^Move / })).toBeNull();
    await expect(canvas.getByRole("heading", { name: /Not in a Division · leave out 2, or add 2 more/ })).toBeVisible();
    await expect(within(canvas.getByRole("list", { name: leagueStartWords.unplaced })).getAllByRole("listitem")).toHaveLength(2);
    const confirm = canvas.getByRole("button", { name: leagueStartWords.submit });
    await expect(confirm).toBeDisabled();

    // Moving the ninth Player up a place swaps them into Division 2; leaving out the last two lets it start.
    await userEvent.click(toggle(canvas, "Ben Hart"));
    await userEvent.click(toggle(canvas, "Nate Cole"));
    await waitFor(() => expect(namesIn(canvas, 2)).toContain("Ben Hart"));
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Nate Cole") }));
    await expect(canvas.getByRole("heading", { name: /Not in a Division · leave out 1, or add 3 more/ })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.leaveNamed("Kit Moore") }));
    await expect(canvas.queryByRole("list", { name: leagueStartWords.unplaced })).toBeNull();
    await expect(confirm).toBeEnabled();
  },
};

const START = "POST /leagues/{leagueId}/start";
const LEAGUE_PAGE = "/manage/leagues/00000000-0000-4000-8000-000000000001";
const four = { competitors: singles(4), divisions: [2, 2] };
function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  if (typeof landed !== "string") return null;
  const query = queryOf(landed);
  const refused = startNotices.read(query);
  const started = leagueNotices.read(query);
  return (
    <div role="region" aria-label="Where it landed">
      {refused && <ErrorState {...refused.words} />}
      {started?.code === "started" && <p>{started.words({ name: "Winter Ladder", endDate: "2026-12-31" })}</p>}
    </div>
  );
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <LeagueStartForm {...args} />
  </div>
);

export const Started: Story = {
  args: four,
  render: landing,
  beforeEach: () => scriptApi({ [START]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.submit }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^All set! Winter Ladder has started\. Each Division's games are to be played by 31 Dec 2026\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${LEAGUE_PAGE}?notice=league.started`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/leagues/{leagueId}/start", {
      params: { path: { leagueId: "00000000-0000-4000-8000-000000000001" } },
      body: { ladder: [id(1), id(2), id(3), id(4)], divisions: [2, 2], leftOut: [], removed: [] },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const StartedAlready: Story = {
  args: four,
  render: landing,
  beforeEach: () => scriptApi({ [START]: { status: 409, body: { type: "already-started" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.submit }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toBeEmptyDOMElement();
    await expect(redirect).toHaveBeenCalledWith(LEAGUE_PAGE);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

const said = ({ title, description }: { title: string; description: string }): string => `${title}${description}`;

export const LeagueChanged: Story = {
  args: four,
  render: landing,
  beforeEach: () => scriptApi({ [START]: { status: 409, body: { type: "league-changed" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.submit }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(said(startNotices.words.refused["league-changed"]));
    await expect(redirect).toHaveBeenCalledWith(`${LEAGUE_PAGE}/start?notice=start.league-changed`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const LadderRefused: Story = {
  args: four,
  render: landing,
  beforeEach: () => scriptApi({ [START]: { status: 400, body: { errors: { divisions: ["A Foursomes Division is always 4 Players."] } } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: leagueStartWords.submit }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(said(startNotices.words.refused["invalid"]));
    await expect(redirect).toHaveBeenCalledWith(`${LEAGUE_PAGE}/start?notice=start.invalid`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

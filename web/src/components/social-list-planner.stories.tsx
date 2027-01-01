import { clubRatingsWords } from "@/words/club-ratings";
import { pickWords } from "@/words/controls";
import { listPlannerWords, describeMove, whatTakingOffDoes } from "@/words/social-list-planner";
import { socialListWords } from "@/words/social-list";
import { listNotices } from "@/words/social-week-notices";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { WeekNotice } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { queryOf, refusalText } from "@/lib/__mocks__/landed";
import { apiCall, scriptApi, type Reply } from "@/lib/api/__mocks__/scripted";
import { SocialListPlanner } from "./social-list-planner";
import type { SocialListEntry } from "./social-list";

const id = (n: number): string => `00000000-0000-4000-8000-0000000006${String(n).padStart(2, "0")}`;

const player = (
  n: number,
  name: string,
  level: number | null,
  gender: "Male" | "Female" | null,
  extra: { rating?: number; results?: number; here?: [rating: number, games: number]; singles?: boolean; genderUnset?: boolean } = {},
): SocialListEntry => ({
  id: id(n),
  playerId: `00000000-0000-4000-8000-0000000007${String(n).padStart(2, "0")}`,
  name,
  guest: false,
  happyToPlaySingles: extra.singles ?? false,
  socialRating: extra.here?.[0] ?? null,
  details: {
    level,
    gender,
    rating: extra.rating ?? 1,
    ratingResults: extra.results ?? null,
    socialGames: extra.here?.[1] ?? 0,
    genderUnset: extra.genderUnset ?? false,
  },
});

const guest = (n: number, name: string, rating: number): SocialListEntry => ({
  id: id(n),
  playerId: null,
  name,
  guest: true,
  happyToPlaySingles: false,
  socialRating: null,
  details: { level: null, gender: null, rating, ratingResults: null, socialGames: 0, genderUnset: false },
});

const JO = player(1, "Jo Bennett", 4, "Male", { rating: 12 });
const NIA = player(2, "Nia Brooks", 3, "Female", { singles: true });
const ALEX = player(3, "Alex Morgan", 3, "Female");
const PAT = guest(4, "Pat Visitor", 3);
const ELLA = player(5, "Ella Grant", 2, "Female", { singles: true });
const CHRIS = player(6, "Chris Lee", 2, null, { singles: true });
const SAM = player(7, "Sam Morgan", null, null);

const meta = {
  title: "Socials/SocialListPlanner",
  component: SocialListPlanner,
  // One court this week: four play, two wait, and a Maybe. On a card's surface, as the page puts it.
  args: {
    socialId: "00000000-0000-4000-8000-000000000051",
    date: "2026-11-26",
    courts: 1,
    singles: "Allowed",
    ins: [JO, NIA, ALEX, PAT, ELLA, CHRIS],
    maybes: [SAM],
    cut: { playing: 4, doublesCourts: 1, singlesCourts: 0 },
    editable: true,
  },
  decorators: [
    (Story) => (
      <div className="rounded-md bg-surface p-4 shadow-card">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SocialListPlanner>;
export default meta;
type Story = StoryObj<typeof meta>;
type Canvas = Parameters<NonNullable<Story["play"]>>[0]["canvas"];

const seen = (element: Element | undefined): string => {
  const copy = element?.cloneNode(true) as Element | undefined;
  copy?.querySelectorAll(".sr-only").forEach((heard) => heard.remove());
  return (copy?.textContent ?? "").replace(/\s+/g, " ").trim();
};

const rows = (canvas: Canvas): string[] =>
  within(canvas.getByRole("list", { name: listPlannerWords.list }))
    .getAllByRole("listitem")
    .map((row) => {
      const [name, details] = row.querySelectorAll(".block");
      const place = row.querySelector("[aria-hidden]")?.textContent;
      return [`${place} ${seen(name)}`, seen(details)].filter(Boolean).join(" · ");
    });

const toggle = (canvas: Canvas, name: string): HTMLElement => canvas.getByRole("button", { name: new RegExp(`^${name}, place \\d`) });

export const OpenWeek: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("4 playing")).toBeVisible();
    await expect(canvas.getByText("· 1 doubles court, of 1 court")).toBeVisible();
    await expect(rows(canvas)).toEqual([
      "1 Jo Bennett · L4 · M · R12",
      "2 Nia Brooks · L3 · F · R1 · singles",
      "3 Alex Morgan · L3 · F · R1",
      "4 Pat Visitor · Guest · R3",
      "5 Ella Grant · L2 · F · R1 · singles · waiting",
      "6 Chris Lee · L2 · R1 · singles · waiting",
    ]);
    await expect(canvas.getByText("Level 4, Male, Rating 12")).toHaveClass("sr-only");
    await expect(canvas.getByText("Level 2, Rating 1, happy to play singles, waiting")).toHaveClass("sr-only");
    await expect(within(canvas.getByRole("list", { name: socialListWords.maybes })).getByRole("listitem")).toHaveTextContent("Sam Morgan");
    // Each name is one toggle, to drag or to tap, with its own Take off beside it.
    await expect(toggle(canvas, "Jo Bennett")).toHaveAttribute("aria-pressed", "false");
    await expect(toggle(canvas, "Chris Lee")).toHaveAccessibleName("Chris Lee, place 6 Level 2, Rating 1, happy to play singles, waiting");
    await expect(canvas.getAllByRole("button", { name: /^Take off / })).toHaveLength(7);
    await expect(canvas.queryByRole("button", { name: /^Move / })).toBeNull();
  },
};

export const WithRatingsHere: Story = {
  args: {
    ins: [
      player(1, "Jo Bennett", 4, "Male", { rating: 1710, here: [1685, 14], singles: true }),
      player(2, "Nia Brooks", 3, "Female", { rating: 1500, here: [1512, 1] }),
      player(3, "Alex Morgan", 3, "Female", { rating: 1500 }),
      PAT,
    ],
    maybes: [],
  },
  play: async ({ canvas }) => {
    await expect(rows(canvas)).toEqual([
      "1 Jo Bennett · L4 · M · R1710 · here 1685 (14 games) · singles",
      "2 Nia Brooks · L3 · F · R1500 · here 1512 (1 game)",
      "3 Alex Morgan · L3 · F · R1500",
      "4 Pat Visitor · Guest · R3",
    ]);
    await expect(
      canvas.getByText("Level 4, Male, Rating 1710, Rating in this social 1685 from 14 games, happy to play singles"),
    ).toHaveClass("sr-only");
  },
};

export const ProvisionalRatings: Story = {
  args: {
    ins: [
      player(1, "Jo Bennett", 4, "Male", { rating: 1714, results: 10 }),
      player(2, "Bartholomew Featherstonehaugh", 3, "Male", { rating: 1690, results: 9, here: [1512, 9], singles: true }),
      player(3, "Alex Morgan", 3, "Female", { rating: 1500, results: 0 }),
      PAT,
    ],
    maybes: [],
  },
  play: async ({ canvas }) => {
    await expect(rows(canvas)).toEqual([
      "1 Jo Bennett · L4 · M · R1714",
      `2 Bartholomew Featherstonehaugh · L3 · M · R1690 · ${clubRatingsWords.provisional} · here 1512 (9 games) · singles`,
      `3 Alex Morgan · L3 · F · R1500 · ${clubRatingsWords.provisional}`,
      "4 Pat Visitor · Guest · R3",
    ]);
    await expect(canvas.getByText(`Level 3, Female, Rating 1500, ${clubRatingsWords.provisional}`)).toHaveClass("sr-only");
    const list = canvas.getAllByRole("list")[0];
    await expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
  },
};

export const DragTheWholeName: Story = {
  play: async ({ canvas }) => {
    const jo = toggle(canvas, "Jo Bennett");
    await waitFor(() =>
      expect([jo.getAttribute("role"), jo.getAttribute("tabindex"), jo.getAttribute("aria-roledescription")]).toEqual([null, null, null]),
    );
    await expect(getComputedStyle(jo).touchAction).toBe("auto");
    await expect(jo.closest("li")?.querySelectorAll("svg")).toHaveLength(2);
  },
};

export const TapToMove: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(toggle(canvas, "Ella Grant"));
    await expect(toggle(canvas, "Ella Grant")).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("status")).toHaveTextContent(listPlannerWords.picked({ name: "Ella Grant", place: 5 }));
    await expect(canvas.getByRole("button", { name: pickWords.cancel })).toBeVisible();
    await userEvent.click(toggle(canvas, "Alex Morgan"));
    await waitFor(() => expect(rows(canvas)[2]).toBe("3 Ella Grant · L2 · F · R1 · singles"));
    await expect(toggle(canvas, "Ella Grant")).toHaveFocus();
    await expect(toggle(canvas, "Ella Grant")).toHaveAttribute("aria-pressed", "false");
    await expect(rows(canvas)[3]).toBe("4 Alex Morgan · L3 · F · R1");
    await expect(rows(canvas)[4]).toBe("5 Pat Visitor · Guest · R3 · waiting");
    await expect(canvas.getByRole("status")).toHaveTextContent("Ella Grant moved up to place 3, playing.");
    await expect(canvas.queryByRole("button", { name: pickWords.cancel })).toBeNull();
  },
};

export const Unpicked: Story = {
  play: async ({ canvas, userEvent }) => {
    const jo = toggle(canvas, "Jo Bennett");
    await userEvent.click(jo);
    await userEvent.click(jo);
    await expect(jo).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByRole("status")).toHaveTextContent(pickWords.nothing);
    await userEvent.click(jo);
    await userEvent.keyboard("{Escape}");
    await expect(jo).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(jo);
    await userEvent.click(canvas.getByRole("button", { name: pickWords.cancel }));
    await expect(jo).toHaveAttribute("aria-pressed", "false");
    await expect(jo).toHaveFocus();
    await expect(rows(canvas)[0]).toBe("1 Jo Bennett · L4 · M · R12");
  },
};

export const SinglesCourt: Story = {
  args: { courts: 2, ins: [NIA, ELLA, JO, ALEX, PAT, SAM], maybes: [] },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("6 playing")).toBeVisible();
    await expect(canvas.getByText("· 1 doubles court and a singles court, of 2 courts")).toBeVisible();
    await expect(canvas.queryByText("waiting")).toBeNull();
    await userEvent.click(toggle(canvas, "Nia Brooks"));
    await userEvent.click(toggle(canvas, "Ella Grant"));
    await waitFor(() => expect(rows(canvas)[1]).toBe("2 Nia Brooks · L3 · F · R1 · singles"));
    await expect(canvas.getByRole("status")).toHaveTextContent("Nia Brooks moved down to place 2, playing.");
  },
};

export const OneTick: Story = {
  args: { courts: 2, ins: [NIA, JO, ALEX, PAT, SAM, { ...ELLA, happyToPlaySingles: false }], maybes: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("4 playing")).toBeVisible();
    await expect(rows(canvas).slice(4)).toEqual(["5 Sam Morgan · No level · R1 · waiting", "6 Ella Grant · L2 · F · R1 · waiting"]);
  },
};

export const TakeOff: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: listPlannerWords.takeOff("Pat Visitor") }));
    const pat = page.getByRole("dialog", { name: listPlannerWords.takeOffTitle("Pat Visitor") });
    await expect(pat).toHaveTextContent(whatTakingOffDoes({ name: "Pat Visitor", guest: true, over: false }));
    await expect(within(pat).getByRole("button", { name: listPlannerWords.takeOffConfirm })).toBeVisible();
  },
};

export const TakeOffAMaybe: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      within(canvas.getByRole("list", { name: socialListWords.maybes })).getByRole("button", {
        name: listPlannerWords.takeOff("Sam Morgan"),
      }),
    );
    const sam = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: listPlannerWords.takeOffTitle("Sam Morgan") });
    await expect(sam).toHaveTextContent("They can reply again, and go to the end.");
  },
};

export const TakeOffUnderWay: Story = {
  args: { over: true },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: listPlannerWords.takeOff("Alex Morgan") }));
    const alex = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: listPlannerWords.takeOffTitle("Alex Morgan") });
    await expect(alex).toHaveTextContent(whatTakingOffDoes({ name: "Alex Morgan", guest: false, over: true }));
    await expect(alex).not.toHaveTextContent(/reply again/);
  },
};

export const Played: Story = {
  args: {
    courts: 2,
    singles: "None",
    ins: [ALEX, NIA, ELLA, { ...SAM, details: { ...SAM.details!, genderUnset: true } }],
    maybes: [],
    editable: false,
    over: true,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryAllByRole("button")).toEqual([]);
    await expect(canvasElement.querySelector("li svg")).toBeNull();
    await expect(rows(canvas)[3]).toBe("4 Sam Morgan Gender not set · No level · R1");
  },
};

export const WithADraw: Story = {
  args: { drawn: { places: 4, empty: 0, doublesCourts: 1, singlesCourts: 0 } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("· in the draw, on 1 doubles court")).toBeVisible();
    await expect(canvas.getByText(listPlannerWords.follows)).toBeVisible();
    await userEvent.click(toggle(canvas, "Pat Visitor"));
    await userEvent.click(toggle(canvas, "Ella Grant"));
    await waitFor(() => expect(rows(canvas)[4]).toBe("5 Pat Visitor · Guest · R3 · waiting"));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      describeMove({ name: "Pat Visitor", up: false, place: 5, plays: false, gets: "Ella Grant" }),
    );
    await expect(toggle(canvas, "Pat Visitor")).toHaveFocus();
    await userEvent.click(toggle(canvas, "Chris Lee"));
    await userEvent.click(toggle(canvas, "Pat Visitor"));
    await waitFor(() => expect(rows(canvas)[4]).toBe("5 Chris Lee · L2 · R1 · singles · waiting"));
    await expect(canvas.getByRole("status")).toHaveTextContent("Chris Lee moved up to place 5, waiting.");
  },
};

export const DrawnWithAnEmptyPlace: Story = {
  args: {
    courts: 2,
    ins: [JO, NIA, ALEX, CHRIS, ELLA, PAT, guest(8, "Robin Fairway", 2)],
    drawn: { places: 8, empty: 1, doublesCourts: 2, singlesCourts: 0 },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("7 playing")).toBeVisible();
    await expect(canvas.getByText("· in the draw, on 2 doubles courts, a place empty")).toBeVisible();
    await expect(canvas.queryByText("waiting")).toBeNull();
  },
};

export const DrawnAndEveryoneLeft: Story = {
  args: { ins: [JO, NIA, ALEX], drawn: { places: 2, empty: 2, doublesCourts: 0, singlesCourts: 1 } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/in the draw, on .*, 2 places empty/)).toBeVisible();
    await expect(canvas.queryByText(/The draw follows the list/)).toBeNull();
    await expect(canvas.queryByText(/Not enough in/)).toBeNull();
  },
};

export const DrawnWithAnEmptyPlaceAndSomeoneWaiting: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { ins: [JO, NIA, ALEX, ELLA, CHRIS], drawn: { places: 4, empty: 1, doublesCourts: 1, singlesCourts: 0 } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("3 playing")).toBeVisible();
    await expect(canvas.getByText("· in the draw, on 1 doubles court, a place empty")).toBeVisible();
    await expect(rows(canvas).filter((row) => row?.endsWith("waiting"))).toHaveLength(2);
  },
};

export const LongNames: Story = {
  args: {
    ins: [{ ...JO, name: "Bartholomew Featherstonehaugh-Cholmondeley" }, NIA, ALEX, { ...PAT, name: "Wilhelmina Fotheringay-Phipps" }],
    maybes: [{ ...SAM, name: "Maximilian Ravenscroft-Wolstenholme" }],
  },
  play: async ({ canvasElement }) => {
    const page = canvasElement.ownerDocument.documentElement;
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};

export const Off: Story = {
  args: { editable: false, off: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("6 in")).toBeVisible();
    await expect(canvas.getByText("· it's off, so nobody plays")).toBeVisible();
    await expect(canvas.queryByText(/playing/)).toBeNull();
    await expect(canvas.queryByText("waiting")).toBeNull();
    await expect(rows(canvas)[5]).toBe("6 Chris Lee · L2 · R1 · singles");
  },
};

export const Empty: Story = {
  args: { ins: [], maybes: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(socialListWords.yet)).toBeVisible();
  },
};

const { socialId, date } = meta.args;
const PAGE = `/manage/socials/${socialId}/weeks/${date}`;
const REORDER = "PUT /socials/{socialId}/sessions/{date}/list";
function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <WeekNotice query={queryOf(landed)} ins={[]} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialListPlanner {...args} />
  </div>
);

export const MoveSaved: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [REORDER]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(toggle(canvas, "Ella Grant"));
    await userEvent.click(toggle(canvas, "Alex Morgan"));
    await waitFor(() => expect(getRouter().replace).toHaveBeenCalledWith(window.location.pathname, { scroll: false }));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/sessions/{date}/list", {
      params: { path: { socialId, date } },
      body: { order: [JO, NIA, ELLA, ALEX, PAT, CHRIS].map((entry) => entry.id) },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(redirect).not.toHaveBeenCalled();
  },
};

const moveRefused = (reply: Reply, notice: string, says: string): Story => ({
  render: landing,
  beforeEach: () => scriptApi({ [REORDER]: reply }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(toggle(canvas, "Ella Grant"));
    await userEvent.click(toggle(canvas, "Alex Morgan"));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=list.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

export const ListChanged = moveRefused(
  { status: 400, body: { errors: { order: ["Each name is on the list once."] } } },
  "list-changed",
  refusalText(listNotices.words.refused["list-changed"]),
);

export const MoveRefused = moveRefused(
  { status: 409, body: { type: "session-ended" } },
  "session-ended",
  refusalText(listNotices.words.refused["session-ended"]),
);

export const MoveChanged = moveRefused(
  { status: 409, body: { type: "something-new" } },
  "changed",
  refusalText(listNotices.words.refused.changed),
);

export const TakenOff: Story = {
  render: landing,
  beforeEach: () => scriptApi({ "DELETE /socials/{socialId}/sessions/{date}/list/{entryId}": { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: listPlannerWords.takeOff("Pat Visitor") }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: listPlannerWords.takeOffTitle("Pat Visitor") });
    await userEvent.click(within(sheet).getByRole("button", { name: listPlannerWords.takeOffConfirm }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(/^Done! Pat Visitor is off the list\.$/);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?name=Pat%20Visitor&notice=list.removed`);
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/socials/{socialId}/sessions/{date}/list/{entryId}", {
      params: { path: { socialId, date, entryId: PAT.id } },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

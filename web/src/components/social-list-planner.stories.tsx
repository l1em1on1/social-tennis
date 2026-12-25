import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { WeekNotice } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { apiCall, scriptApi, type Reply } from "@/lib/api/__mocks__/scripted";
import { SocialListPlanner } from "./social-list-planner";
import type { SocialListEntry } from "./social-list";

/** The nth entry's id. */
const id = (n: number): string => `00000000-0000-4000-8000-0000000006${String(n).padStart(2, "0")}`;

/** A member on the list, with what its managers see of them. */
const player = (
  n: number,
  name: string,
  level: number | null,
  gender: "Male" | "Female" | null,
  extra: { rating?: number; here?: [rating: number, games: number]; singles?: boolean; genderUnset?: boolean } = {},
): SocialListEntry => ({
  id: id(n),
  playerId: `00000000-0000-4000-8000-0000000007${String(n).padStart(2, "0")}`,
  name,
  guest: false,
  happyToPlaySingles: extra.singles ?? false,
  socialRating: extra.here?.[0] ?? null,
  details: { level, gender, rating: extra.rating ?? 1, socialGames: extra.here?.[1] ?? 0, genderUnset: extra.genderUnset ?? false },
});

/** A guest on the list, with what its managers see of them. */
const guest = (n: number, name: string, rating: number): SocialListEntry => ({
  id: id(n),
  playerId: null,
  name,
  guest: true,
  happyToPlaySingles: false,
  socialRating: null,
  details: { level: null, gender: null, rating, socialGames: 0, genderUnset: false },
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

/** What an element shows, without what only a screen reader hears. */
const seen = (element: Element | undefined): string => {
  const copy = element?.cloneNode(true) as Element | undefined;
  copy?.querySelectorAll(".sr-only").forEach((heard) => heard.remove());
  return (copy?.textContent ?? "").replace(/\s+/g, " ").trim();
};

/** Each row as seen: its place, the name, and its details' line, "1 Jo Bennett · L4 · M · R12". */
const rows = (canvas: Canvas): string[] =>
  within(canvas.getByRole("list", { name: "On the list" }))
    .getAllByRole("listitem")
    .map((row) => {
      const [name, details] = row.querySelectorAll(".block");
      const place = row.querySelector("[aria-hidden]")?.textContent;
      return [`${place} ${seen(name)}`, seen(details)].filter(Boolean).join(" · ");
    });

/** A name's toggle on the list, heard as the name, then its place. */
const toggle = (canvas: Canvas, name: string): HTMLElement => canvas.getByRole("button", { name: new RegExp(`^${name}, place \\d`) });

/**
 * An open week, as its managers plan it: one list, in order, each name's place, its details on one line, in words for
 * a screen reader, and "waiting" past the courts' cut; the Maybes on a line under it.
 */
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
    await expect(within(canvas.getByRole("list", { name: "Maybes" })).getByRole("listitem")).toHaveTextContent("Sam Morgan");
    // Each name is one toggle, to drag or to tap, with its own Take off beside it.
    await expect(toggle(canvas, "Jo Bennett")).toHaveAttribute("aria-pressed", "false");
    await expect(toggle(canvas, "Chris Lee")).toHaveAccessibleName("Chris Lee, place 6 Level 2, Rating 1, happy to play singles, waiting");
    await expect(canvas.getAllByRole("button", { name: /^Take off / })).toHaveLength(7);
    await expect(canvas.queryByRole("button", { name: /^Move / })).toBeNull();
  },
};

/** In a Social that keeps scores: each Player's rating there too, and how many games it's from, in words for a screen reader. */
export const WithRatingsHere: Story = {
  args: {
    ins: [
      player(1, "Jo Bennett", 4, "Male", { rating: 2210, here: [2185, 14], singles: true }),
      player(2, "Nia Brooks", 3, "Female", { rating: 1800, here: [1812, 1] }),
      player(3, "Alex Morgan", 3, "Female", { rating: 1800 }),
      PAT,
    ],
    maybes: [],
  },
  play: async ({ canvas }) => {
    await expect(rows(canvas)).toEqual([
      "1 Jo Bennett · L4 · M · R2210 · here 2185 (14 games) · singles",
      "2 Nia Brooks · L3 · F · R1800 · here 1812 (1 game)",
      "3 Alex Morgan · L3 · F · R1800",
      "4 Pat Visitor · Guest · R3",
    ]);
    await expect(
      canvas.getByText("Level 4, Male, Rating 2210, Rating in this social 2185 from 14 games, happy to play singles"),
    ).toHaveClass("sr-only");
  },
};

/**
 * The whole name is what a pointer drags: its toggle, which still lets a finger's swipe scroll the page, a drag
 * starting only after a hold. The drag library adds no role, tabindex or words of its own.
 */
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

/**
 * Tap a name, then where it goes: the first tap picks it, in the ball's yellow, and the bar pinned above the nav says
 * so; the second moves it to the place tapped, everyone between shifting by one. It shows at once, focus follows the
 * name moved, and the list says where they are.
 */
export const TapToMove: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(toggle(canvas, "Ella Grant"));
    await expect(toggle(canvas, "Ella Grant")).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("status")).toHaveTextContent("Ella Grant picked, at place 5. Now tap where they go.");
    await expect(canvas.getByRole("button", { name: "Cancel" })).toBeVisible();
    await userEvent.click(toggle(canvas, "Alex Morgan"));
    await waitFor(() => expect(rows(canvas)[2]).toBe("3 Ella Grant · L2 · F · R1 · singles"));
    await expect(toggle(canvas, "Ella Grant")).toHaveFocus();
    await expect(toggle(canvas, "Ella Grant")).toHaveAttribute("aria-pressed", "false");
    await expect(rows(canvas)[3]).toBe("4 Alex Morgan · L3 · F · R1");
    await expect(rows(canvas)[4]).toBe("5 Pat Visitor · Guest · R3 · waiting");
    await expect(canvas.getByRole("status")).toHaveTextContent("Ella Grant moved up to place 3, playing.");
    await expect(canvas.queryByRole("button", { name: "Cancel" })).toBeNull();
  },
};

/** A pick is let go by a second tap on it, by Escape, or by the bar's Cancel, which puts focus back on the name. */
export const Unpicked: Story = {
  play: async ({ canvas, userEvent }) => {
    const jo = toggle(canvas, "Jo Bennett");
    await userEvent.click(jo);
    await userEvent.click(jo);
    await expect(jo).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.getByRole("status")).toHaveTextContent("Nothing picked.");
    await userEvent.click(jo);
    await userEvent.keyboard("{Escape}");
    await expect(jo).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(jo);
    await userEvent.click(canvas.getByRole("button", { name: "Cancel" }));
    await expect(jo).toHaveAttribute("aria-pressed", "false");
    await expect(jo).toHaveFocus();
    await expect(rows(canvas)[0]).toBe("1 Jo Bennett · L4 · M · R12");
  },
};

/**
 * With singles allowed and two courts, two left over get the second court for singles when two or more on the list
 * ticked it, wherever they are: a move doesn't change who plays.
 */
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

/** One tick isn't enough for a singles court: with only Nia ticking, the two left over wait for a fourth. */
export const OneTick: Story = {
  args: { courts: 2, ins: [NIA, JO, ALEX, PAT, SAM, { ...ELLA, happyToPlaySingles: false }], maybes: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("4 playing")).toBeVisible();
    await expect(rows(canvas).slice(4)).toEqual(["5 Sam Morgan · No level · R1 · waiting", "6 Ella Grant · L2 · F · R1 · waiting"]);
  },
};

/** One sheet takes anyone off, which each name's own Take off opens with theirs; a guest just comes off. */
export const TakeOff: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "Take off Pat Visitor" }));
    const pat = page.getByRole("dialog", { name: "Take Pat Visitor off the list?" });
    await expect(pat).toHaveTextContent("Pat Visitor comes off this week's list.");
    await expect(within(pat).getByRole("button", { name: "Take off the list" })).toBeVisible();
  },
};

/** A Maybe has no place to move, so its own button on the Maybes' line takes them off. */
export const TakeOffAMaybe: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(within(canvas.getByRole("list", { name: "Maybes" })).getByRole("button", { name: "Take off Sam Morgan" }));
    const sam = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Take Sam Morgan off the list?" });
    await expect(sam).toHaveTextContent("They can reply again, and go to the end.");
  },
};

/**
 * On the night its managers still take anyone off, but replies are closed: a Player taken off can't reply again, so
 * the sheet says only a manager can put them back.
 */
export const TakeOffUnderWay: Story = {
  args: { over: true },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Take off Alex Morgan" }));
    const alex = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Take Alex Morgan off the list?" });
    await expect(alex).toHaveTextContent(
      "Alex Morgan comes off this week's list, with no reply. Replies are closed, so only a manager can put them back.",
    );
    await expect(alex).not.toHaveTextContent(/reply again/);
  },
};

/** A week played, for women only: the list as it was, nothing to move or drag, and Sam's gender marked as not set. */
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

/**
 * Once the draw's made, its places are the top of the list, and the list says moving someone out of them changes the
 * draw: before, in words, and as it happens, aloud. A move across the line hands that place on.
 */
export const WithADraw: Story = {
  args: { drawn: { places: 4, empty: 0, doublesCourts: 1, singlesCourts: 0 } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("· in the draw, on 1 doubles court")).toBeVisible();
    await expect(
      canvas.getByText("The draw follows the list: move someone down to waiting, and whoever moves up takes their place in every round."),
    ).toBeVisible();
    await userEvent.click(toggle(canvas, "Pat Visitor"));
    await userEvent.click(toggle(canvas, "Ella Grant"));
    await waitFor(() => expect(rows(canvas)[4]).toBe("5 Pat Visitor · Guest · R3 · waiting"));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Pat Visitor moved down to place 5, waiting. Ella Grant takes their place in the draw.",
    );
    await expect(toggle(canvas, "Pat Visitor")).toHaveFocus();
    await userEvent.click(toggle(canvas, "Chris Lee"));
    await userEvent.click(toggle(canvas, "Pat Visitor"));
    await waitFor(() => expect(rows(canvas)[4]).toBe("5 Chris Lee · L2 · R1 · singles · waiting"));
    await expect(canvas.getByRole("status")).toHaveTextContent("Chris Lee moved up to place 5, waiting.");
  },
};

/** After someone left with nobody waiting: all seven play by the draw of eight, and it says a place is empty. */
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

/** Everyone in the draw has left, with others waiting: its places are empty, not the list too short. */
export const DrawnAndEveryoneLeft: Story = {
  args: { ins: [JO, NIA, ALEX], drawn: { places: 2, empty: 2, doublesCourts: 0, singlesCourts: 1 } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/in the draw, on .*, 2 places empty/)).toBeVisible();
    await expect(canvas.queryByText(/The draw follows the list/)).toBeNull();
    await expect(canvas.queryByText(/Not enough in/)).toBeNull();
  },
};

/** After someone left with others waiting: they wait still, though a place is empty, until a manager gives it to one. */
export const DrawnWithAnEmptyPlaceAndSomeoneWaiting: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  args: { ins: [JO, NIA, ALEX, ELLA, CHRIS], drawn: { places: 4, empty: 1, doublesCourts: 1, singlesCourts: 0 } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("3 playing")).toBeVisible();
    await expect(canvas.getByText("· in the draw, on 1 doubles court, a place empty")).toBeVisible();
    await expect(rows(canvas).filter((row) => row?.endsWith("waiting"))).toHaveLength(2);
  },
};

/** Long names wrap in their row, and nothing runs off a phone. */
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

/**
 * A week that's off, for its managers: its list is kept for its coming back, in order, but nobody plays, so nobody's
 * marked waiting either, as the pills above say ("6 on the list").
 */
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
    await expect(canvas.getByText("Nobody's in yet.")).toBeVisible();
  },
};

/*
 * The real `reorderSocialList` and `removeFromSocialList` (ADR-0042), with the API's reply scripted. Refused, or with
 * someone taken off, they land on the week's page for its managers, so these render what it says above its cards.
 */
const { socialId, date } = meta.args;
const PAGE = `/manage/socials/${socialId}/weeks/${date}`;
const REORDER = "PUT /socials/{socialId}/sessions/{date}/list";
/** Where the action landed, as the week's page reads the redirect's query. */
function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <WeekNotice query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)} ins={[]} />
    </div>
  ) : null;
}

/** The list, with what's said where a write lands. */
const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialListPlanner {...args} />
  </div>
);

/** A move saved: the whole order is sent, and the app refreshes where it is, dropping any message from before. */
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

/** A move refused: the list loads again as it is, saying why, with nothing refreshed. */
const moveRefused = (reply: Reply, notice: string, says: RegExp): Story => ({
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

/** An id twice, from a page out of date (a 400): the list changed under it. */
export const ListChanged = moveRefused(
  { status: 400, body: { errors: { order: ["Each name is on the list once."] } } },
  "list-changed",
  /^That didn't saveThings moved while you were sorting the list\. Have a look and try again\.$/,
);

/** The week has been played meanwhile: the API's type has words of its own. */
export const MoveRefused = moveRefused(
  { status: 409, body: { type: "session-ended" } },
  "session-ended",
  /^That didn't saveThis week's been played, so its list stays as it was\.$/,
);

/** Refused by a type the page has no words for: things moved. */
export const MoveChanged = moveRefused(
  { status: 409, body: { type: "something-new" } },
  "changed",
  /^That didn't saveThings moved while you were looking\. Have a look and try again\.$/,
);

/** Pat taken off, from the sheet: the whole app refreshes, and the page names who went. */
export const TakenOff: Story = {
  render: landing,
  beforeEach: () => scriptApi({ "DELETE /socials/{socialId}/sessions/{date}/list/{entryId}": { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Take off Pat Visitor" }));
    const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Take Pat Visitor off the list?" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Take off the list" }));
    await expect(await canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(/^Done! Pat Visitor is off the list\.$/);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?name=Pat%20Visitor&notice=list.removed`);
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/socials/{socialId}/sessions/{date}/list/{entryId}", {
      params: { path: { socialId, date, entryId: PAT.id } },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

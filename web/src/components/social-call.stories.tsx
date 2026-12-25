import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { WeekNotice } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { SocialCall } from "./social-call";
import { CLUB_NIGHT_COURTS, CLUB_NIGHT_ID, drawOf, EMPTY_PLACE_DRAW, EMPTY_PLACE_LIST, named, PLAYERS, weekOf } from "./social-story-data";

const CALL = "POST /socials/{socialId}/sessions/{date}/calls";

/** Where the action landed, as the week's page reads the redirect's query. */
function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <WeekNotice query={Object.fromEntries(new URL(landed, "http://localhost").searchParams)} ins={[]} />
  ) : null;
}

const meta = {
  title: "Socials/SocialCall",
  component: SocialCall,
  // Two courts, and a list that fills one.
  args: { socialId: CLUB_NIGHT_ID, week: weekOf({ canManage: true, courts: CLUB_NIGHT_COURTS }), ended: false },
  render: (args) => (
    <div className="flex flex-col gap-4">
      <Landed />
      <SocialCall {...args} />
    </div>
  ),
} satisfies Meta<typeof SocialCall>;
export default meta;
type Story = StoryObj<typeof meta>;
type Play = Parameters<NonNullable<Story["play"]>>[0];

/** Opens the sheet, checks what it says, and sends the call. */
async function askThem({ canvas, canvasElement, userEvent }: Play, says: RegExp): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: "Call for players" }));
  const sheet = within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Call for players?" });
  await expect(sheet).toHaveTextContent(says);
  await userEvent.click(within(sheet).getByRole("button", { name: "Ask them" }));
}

/** A court short: asked first, then sent. */
export const ShortOfACourt: Story = {
  beforeEach: () => scriptApi({ [CALL]: { status: 204 } }),
  play: async (context) => {
    await askThem(context, /Whoever says In goes on the list, as usual\./);
    await expect(await context.canvas.findByText(/^Done! We've asked everyone who could play\./)).toBeVisible();
    await expect(apiCall).toHaveBeenCalledWith("POST", "/socials/{socialId}/sessions/{date}/calls", {
      params: { path: { socialId: CLUB_NIGHT_ID, date: "2026-11-26" } },
    });
  },
};

/** An empty place in the draw: whoever answers waits for it. Another manager called meanwhile, so nobody hears twice. */
export const CalledMeanwhile: Story = {
  args: { week: weekOf({ canManage: true, courts: CLUB_NIGHT_COURTS, list: EMPTY_PLACE_LIST, draw: EMPTY_PLACE_DRAW }) },
  beforeEach: () => scriptApi({ [CALL]: { status: 409, body: { type: "called-lately" } } }),
  play: async (context) => {
    await askThem(context, /whoever says In waits until you give them a place\./);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(/^Nobody was askedSomeone called for players/);
    await expect(redirect).toHaveBeenCalledWith(`/manage/socials/${CLUB_NIGHT_ID}/weeks/2026-11-26?notice=call.called-lately`);
  },
};

/** Called a while ago: no button until they can again. */
export const CalledLately: Story = {
  args: { week: weekOf({ canManage: true, courts: CLUB_NIGHT_COURTS, calledLately: true }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/^The call for players has gone out\./)).toBeVisible();
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

// Drawn for eight, then two dropped out: with singles, the six left fill both courts, but not the draw.
const SIX_IN = {
  ...EMPTY_PLACE_LIST,
  playing: [...EMPTY_PLACE_LIST.playing, ...EMPTY_PLACE_LIST.waiting.slice(0, 2)],
  waiting: [],
  doublesCourts: 1,
  singlesCourts: 1,
};
const TWO_EMPTY = drawOf(
  [...SIX_IN.playing, null, null],
  [
    [
      { court: 1, side1: [6, 2], side2: [7, 1] },
      { court: 2, side1: [3, 8], side2: [4, 5] },
    ],
  ],
);

/** Every court has enough players, but the draw has empty places. */
export const EmptyPlacesInTheDraw: Story = {
  args: { week: weekOf({ canManage: true, courts: CLUB_NIGHT_COURTS, list: SIX_IN, draw: TWO_EMPTY }) },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Call for players" })).toBeVisible();
  },
};

/** As many wait as the draw has empty places: whoever runs it gives them those, so there's nobody to call for. */
export const EnoughWaiting: Story = {
  args: {
    week: weekOf({
      canManage: true,
      courts: CLUB_NIGHT_COURTS,
      list: {
        ...SIX_IN,
        maybes: [],
        playing: [...SIX_IN.playing, named(48, PLAYERS.sam), named(49, { guest: "Kit Visitor" })],
        doublesCourts: 2,
        singlesCourts: 0,
      },
      draw: TWO_EMPTY,
    }),
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

/** Its one court is full: nothing to call for. */
export const Full: Story = {
  args: { week: weekOf({ canManage: true }) },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button")).toBeNull();
  },
};

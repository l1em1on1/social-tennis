import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { ClubNotice } from "@/app/(app)/manage/clubs/[clubId]/notices";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { ClubCourts } from "./club-courts";
import { CLUB_COURTS } from "./social-story-data";

const RIVERSIDE = { id: "00000000-0000-4000-8000-0000000000c1", name: "Riverside Tennis Club", courts: CLUB_COURTS };

const meta = {
  title: "Manage/ClubCourts",
  component: ClubCourts,
  args: { club: RIVERSIDE },
} satisfies Meta<typeof ClubCourts>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A club's courts on its page: each by number, surface and lights, court 6 closed. Its pencil opens it to change, with
 * Closed ticked; "Add a court" opens an empty one, with no Closed to tick.
 */
export const Courts: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByRole("heading", { name: "Courts (6)" })).toBeVisible();
    await expect(canvas.getAllByRole("listitem").map((item) => item.firstElementChild?.textContent)).toEqual([
      "Court 1 · Acrylic · Lights",
      "Court 2 · Acrylic · Lights",
      "Court 3 · Astro · Lights",
      "Court 4 · Astro · Lights",
      "Court 5 · Astro",
      "Court 6 · AstroClosed",
    ]);

    await userEvent.click(canvas.getByRole("button", { name: "Change Court 6" }));
    const six = within(page.getByRole("dialog", { name: "Court 6" }));
    await expect(six.getByLabelText("Number")).toHaveValue(6);
    await expect(six.getByLabelText("Surface")).toHaveValue("Astro");
    await expect(six.getByRole("checkbox", { name: /Lights/ })).not.toBeChecked();
    await expect(six.getByRole("checkbox", { name: /Closed/ })).toBeChecked();
    await userEvent.click(six.getByRole("button", { name: "Close" }));

    await userEvent.click(canvas.getByRole("button", { name: "Add a court to Riverside Tennis Club" }));
    const added = within(page.getByRole("dialog", { name: "Add a court" }));
    await expect(added.getByLabelText("Number")).toHaveValue(null);
    await expect(added.getByLabelText("Surface")).toHaveValue("Astro");
    await expect(added.queryByRole("checkbox", { name: /Closed/ })).toBeNull();
    await expect(added.getByRole("button", { name: "Add the court" })).toBeVisible();
  },
};

/** A club with no courts yet: its socials pick theirs from those added here. */
export const NoCourts: Story = {
  args: { club: { ...RIVERSIDE, courts: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Courts (0)" })).toBeVisible();
    await expect(canvas.getByText("None yet. Add the club's courts, and its socials pick theirs from them.")).toBeVisible();
  },
};

/*
 * The real `addClubCourt` and `updateClubCourt` (ADR-0042), with the API's reply scripted. Where they land is the
 * Club's page's to show, so a story renders what that page reads from the query it's sent back with (`ClubNotice`).
 * The page is snapshotted from e2e, so these take no snapshot.
 */
const ADD = "POST /clubs/{clubId}/courts";
const CHANGE = "PUT /clubs/{clubId}/courts/{courtId}";
const noSnapshot = { chromatic: { disableSnapshot: true } };

const CLUB_PAGE = `/manage/clubs/${RIVERSIDE.id}`;

type Play = Parameters<NonNullable<Story["play"]>>[0];

/** A page's query, as Next.js hands it to the page it redirected to. */
const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/** Where the action landed, as the Club's page shows it: the redirect, pushed to the router, read by the page's own notice. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <ClubNotice query={queryOf(landed)} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <ClubCourts {...args} />
  </div>
);

/** Adds court 7, with lights, from the sheet. */
async function addSeven({ canvas, canvasElement, userEvent }: Play) {
  await userEvent.click(canvas.getByRole("button", { name: "Add a court to Riverside Tennis Club" }));
  const sheet = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Add a court" }));
  await userEvent.type(sheet.getByLabelText("Number"), "7");
  await userEvent.click(sheet.getByRole("checkbox", { name: /Lights/ }));
  await userEvent.click(sheet.getByRole("button", { name: "Add the court" }));
}

/** Added: the Club's page refreshes, and says which court is saved. */
export const CourtAdded: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 201, body: { id: "00000000-0000-4000-8000-000000c70007" } } }),
  play: async (context) => {
    await addSeven(context);
    await expect(await context.canvas.findByRole("status")).toHaveTextContent("Got it! Court 7 is saved.");
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?court=7&notice=courts.saved`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/courts", {
      params: { path: { clubId: RIVERSIDE.id } },
      body: { number: 7, surface: "Astro", lights: true },
    });
    await expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE);
  },
};

/** The club has a court 7 already (another manager added it meanwhile): the API's type travels, and the page says so. */
export const CourtNumberTaken: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 409, body: { type: "court-number-taken" } } }),
  play: async (context) => {
    await addSeven(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      /^That court didn't saveThe club has a court with that number already\. Give it another\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=courts.court-number-taken`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** The API refused the court's values: the page says what it takes, and nothing refreshes. */
export const CourtRefused: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 400, body: { errors: { Number: ["A court's number is 1 to 99."] } } } }),
  play: async (context) => {
    await addSeven(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      /^That court didn't saveGive it a number from 1 to 99, and pick its surface from the list\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=courts.invalid`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** Court 6 opened again: the change lands as an added court does. */
export const CourtChanged: Story = {
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [CHANGE]: { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Change Court 6" }));
    const six = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Court 6" }));
    await userEvent.click(six.getByRole("checkbox", { name: /Closed/ }));
    await userEvent.click(six.getByRole("button", { name: "Save Court 6" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?court=6&notice=courts.saved`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/courts/{courtId}", {
      params: { path: { clubId: RIVERSIDE.id, courtId: CLUB_COURTS[5].id } },
      body: { number: 6, surface: "Astro", lights: false, disabled: false },
    });
    await expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE);
  },
};

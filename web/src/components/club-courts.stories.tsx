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
 * A club's courts on its page: each by number, surface and lights, court 6 closed for a week. Its pencil opens it to
 * change, with its closure's days to change or remove, and a new one to add; "Add a court" opens an empty one, with
 * no closures yet.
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
      "Court 6 · AstroClosed 14–20 December",
    ]);

    await userEvent.click(canvas.getByRole("button", { name: "Change Court 6" }));
    const six = within(page.getByRole("dialog", { name: "Court 6" }));
    await expect(six.getByLabelText("Number")).toHaveValue(6);
    await expect(six.getByLabelText("Surface")).toHaveValue("Astro");
    await expect(six.getByRole("checkbox", { name: /Lights/ })).not.toBeChecked();
    await expect(six.getByRole("heading", { name: "When it's closed" })).toBeVisible();
    const closed = within(six.getByRole("group", { name: "Closed 14–20 December" }));
    await expect(closed.getByLabelText("First day")).toHaveValue("2026-12-14");
    await expect(closed.getByLabelText(/Last day/)).toHaveValue("2026-12-20");
    await expect(closed.getByRole("button", { name: "Save the closure, 14–20 December" })).toBeVisible();
    await expect(closed.getByRole("button", { name: "Remove the closure, 14–20 December" })).toBeVisible();
    const another = within(six.getByRole("group", { name: "Close it" }));
    await expect(another.getByLabelText("First day")).toHaveValue("");
    await expect(another.getByRole("button", { name: "Close Court 6" })).toBeVisible();
    await userEvent.click(six.getByRole("button", { name: "Close" }));

    await userEvent.click(canvas.getByRole("button", { name: "Add a court to Riverside Tennis Club" }));
    const added = within(page.getByRole("dialog", { name: "Add a court" }));
    await expect(added.getByLabelText("Number")).toHaveValue(null);
    await expect(added.getByLabelText("Surface")).toHaveValue("Astro");
    await expect(added.queryByRole("group", { name: "Close it" })).toBeNull();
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
 * The real `addClubCourt`, `updateClubCourt` and the closures' actions (ADR-0042), with the API's reply scripted. Where they land is the
 * Club's page's to show, so a story renders what that page reads from the query it's sent back with (`ClubNotice`).
 * The page is snapshotted from e2e, so these take no snapshot.
 */
const ADD = "POST /clubs/{clubId}/courts";
const CHANGE = "PUT /clubs/{clubId}/courts/{courtId}";
const CLOSE = "POST /clubs/{clubId}/courts/{courtId}/closures";
const REMOVE_CLOSURE = "DELETE /clubs/{clubId}/courts/{courtId}/closures/{closureId}";
const noSnapshot = { chromatic: { disableSnapshot: true } };

const CLUB_PAGE = `/manage/clubs/${RIVERSIDE.id}`;

type Play = Parameters<NonNullable<Story["play"]>>[0];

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

/** Court 6 gets lights: the change lands as an added court does. */
export const CourtChanged: Story = {
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [CHANGE]: { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Change Court 6" }));
    const six = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Court 6" }));
    await userEvent.click(six.getByRole("checkbox", { name: /Lights/ }));
    await userEvent.click(six.getByRole("button", { name: "Save Court 6" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?court=6&notice=courts.saved`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/courts/{courtId}", {
      params: { path: { clubId: RIVERSIDE.id, courtId: CLUB_COURTS[5].id } },
      body: { number: 6, surface: "Astro", lights: true },
    });
    await expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE);
  },
};

/** Court 4's new closure, from its first day and no last: until further notice. */
async function closeFour({ canvas, canvasElement, userEvent }: Play, lastDay?: string) {
  await userEvent.click(canvas.getByRole("button", { name: "Change Court 4" }));
  const four = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Court 4" }));
  const closure = within(four.getByRole("group", { name: "Close it" }));
  await userEvent.type(closure.getByLabelText("First day"), "2027-01-04");
  if (lastDay) await userEvent.type(closure.getByLabelText(/Last day/), lastDay);
  await userEvent.click(closure.getByRole("button", { name: "Close Court 4" }));
}

/** Court 4 closed until further notice: the Club's page refreshes, and says its closure is saved. */
export const ClosureAdded: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 201, body: { id: "00000000-0000-4000-8000-000000c80002" } } }),
  play: async (context) => {
    await closeFour(context);
    await expect(await context.canvas.findByRole("status")).toHaveTextContent("Got it! Court 4's closure is saved.");
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?court=4&notice=closures.saved`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/courts/{courtId}/closures", {
      params: { path: { clubId: RIVERSIDE.id, courtId: CLUB_COURTS[3].id } },
      body: { firstDay: "2027-01-04", lastDay: null },
    });
    await expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE);
  },
};

/** A last day before the first: the page says what a closure takes, and nothing's sent. */
export const ClosureRefused: Story = {
  parameters: noSnapshot,
  render: landing,
  play: async (context) => {
    await closeFour(context, "2027-01-03");
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      /^That closure didn't savePick its first day, and a last day on or after it, or none\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=closures.invalid`);
    await expect(apiCall).not.toHaveBeenCalled();
  },
};

/** Court 6's closure called off: it's gone, and the page says so. */
export const ClosureRemoved: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [REMOVE_CLOSURE]: { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Change Court 6" }));
    const six = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Court 6" }));
    await userEvent.click(six.getByRole("button", { name: "Remove the closure, 14–20 December" }));
    await expect(await canvas.findByRole("status")).toHaveTextContent("Done! Court 6's closure is gone.");
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?court=6&notice=closures.removed`);
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/clubs/{clubId}/courts/{courtId}/closures/{closureId}", {
      params: { path: { clubId: RIVERSIDE.id, courtId: CLUB_COURTS[5].id, closureId: CLUB_COURTS[5].closures[0].id } },
    });
    await expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE);
  },
};

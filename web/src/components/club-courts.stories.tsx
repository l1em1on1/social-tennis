import { closeWord } from "@/words/controls";
import { courtName, courtWords } from "@/words/courts";
import { courtNotices, closureNotices } from "@/words/manage-notices";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor, within } from "storybook/test";
import { ClubNotice } from "@/app/(app)/manage/clubs/[clubId]/notices";
import { queryOf } from "@/lib/__mocks__/landed";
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

export const Courts: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByRole("heading", { name: `${courtWords.title} (6)` })).toBeVisible();
    await expect(canvas.getAllByRole("listitem").map((item) => item.firstElementChild?.textContent)).toEqual([
      `${courtName(1)} · Acrylic · ${courtWords.lights}`,
      `${courtName(2)} · Acrylic · ${courtWords.lights}`,
      `${courtName(3)} · Astro · ${courtWords.lights}`,
      `${courtName(4)} · Astro · ${courtWords.lights}`,
      `${courtName(5)} · Astro`,
      `${courtName(6)} · Astro${courtWords.closed("14–20 December")}`,
    ]);

    await userEvent.click(canvas.getByRole("button", { name: courtWords.edit(6) }));
    const six = within(page.getByRole("dialog", { name: courtName(6) }));
    await expect(six.getByLabelText(courtWords.number)).toHaveValue(6);
    await expect(six.getByLabelText(courtWords.surface)).toHaveValue("Astro");
    await expect(six.getByRole("checkbox", { name: `${courtWords.lights} ${courtWords.lightsHint}` })).not.toBeChecked();
    await expect(six.getByRole("heading", { name: courtWords.closures })).toBeVisible();
    const closed = within(six.getByRole("group", { name: courtWords.closed("14–20 December") }));
    await expect(closed.getByLabelText(courtWords.first)).toHaveValue("2026-12-14");
    await expect(closed.getByLabelText(courtWords.last)).toHaveValue("2026-12-20");
    await expect(closed.getByRole("button", { name: `${courtWords.save} ${courtWords.closure("14–20 December")}` })).toBeVisible();
    await expect(closed.getByRole("button", { name: `${courtWords.remove} ${courtWords.closure("14–20 December")}` })).toBeVisible();
    const another = within(six.getByRole("group", { name: courtWords.close }));
    await expect(another.getByLabelText(courtWords.first)).toHaveValue("");
    await expect(another.getByRole("button", { name: courtWords.closeCourt(6) })).toBeVisible();
    await userEvent.click(six.getByRole("button", { name: closeWord }));

    await userEvent.click(canvas.getByRole("button", { name: courtWords.addTo(RIVERSIDE.name) }));
    const added = within(page.getByRole("dialog", { name: courtWords.add }));
    await expect(added.getByLabelText(courtWords.number)).toHaveValue(null);
    await expect(added.getByLabelText(courtWords.surface)).toHaveValue("Astro");
    await expect(added.queryByRole("group", { name: courtWords.close })).toBeNull();
    await expect(added.getByRole("button", { name: courtWords.submit })).toBeVisible();
  },
};

export const NoCourts: Story = {
  args: { club: { ...RIVERSIDE, courts: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: `${courtWords.title} (0)` })).toBeVisible();
    await expect(canvas.getByText(courtWords.empty)).toBeVisible();
  },
};

const ADD = "POST /clubs/{clubId}/courts";
const CHANGE = "PUT /clubs/{clubId}/courts/{courtId}";
const CLOSE = "POST /clubs/{clubId}/courts/{courtId}/closures";
const REMOVE_CLOSURE = "DELETE /clubs/{clubId}/courts/{courtId}/closures/{closureId}";
const CLUB_PAGE = `/manage/clubs/${RIVERSIDE.id}`;

type Play = Parameters<NonNullable<Story["play"]>>[0];

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <ClubNotice query={queryOf(landed)} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <ClubCourts {...args} />
  </div>
);

async function addSeven({ canvas, canvasElement, userEvent }: Play): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: courtWords.addTo(RIVERSIDE.name) }));
  const sheet = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: courtWords.add }));
  await userEvent.type(sheet.getByLabelText(courtWords.number), "7");
  await userEvent.click(sheet.getByRole("checkbox", { name: `${courtWords.lights} ${courtWords.lightsHint}` }));
  await userEvent.click(sheet.getByRole("button", { name: courtWords.submit }));
}

export const CourtAdded: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 201, body: { id: "00000000-0000-4000-8000-000000c70007" } } }),
  play: async (context) => {
    await addSeven(context);
    await expect(await context.canvas.findByRole("status")).toHaveTextContent(courtName(7));
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?court=7&notice=courts.saved`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/courts", {
      params: { path: { clubId: RIVERSIDE.id } },
      body: { number: 7, surface: "Astro", lights: true },
    });
    await expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE);
  },
};

export const CourtNumberTaken: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 409, body: { type: "court-number-taken" } } }),
  play: async (context) => {
    await addSeven(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      courtNotices.words.refused["court-number-taken"].title + courtNotices.words.refused["court-number-taken"].description,
    );
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=courts.court-number-taken`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const CourtRefused: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 400, body: { errors: { Number: ["A court's number is 1 to 99."] } } } }),
  play: async (context) => {
    await addSeven(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      courtNotices.words.refused.invalid.title + courtNotices.words.refused.invalid.description,
    );
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=courts.invalid`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const CourtChanged: Story = {
  beforeEach: () => scriptApi({ [CHANGE]: { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: courtWords.edit(6) }));
    const six = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: courtName(6) }));
    await userEvent.click(six.getByRole("checkbox", { name: `${courtWords.lights} ${courtWords.lightsHint}` }));
    await userEvent.click(six.getByRole("button", { name: `${courtWords.save} ${courtName(6)}` }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?court=6&notice=courts.saved`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/courts/{courtId}", {
      params: { path: { clubId: RIVERSIDE.id, courtId: CLUB_COURTS[5].id } },
      body: { number: 6, surface: "Astro", lights: true },
    });
    await expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE);
  },
};

async function closeFour({ canvas, canvasElement, userEvent }: Play, lastDay?: string): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: courtWords.edit(4) }));
  const four = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: courtName(4) }));
  const closure = within(four.getByRole("group", { name: courtWords.close }));
  await userEvent.type(closure.getByLabelText(courtWords.first), "2027-01-04");
  if (lastDay) await userEvent.type(closure.getByLabelText(courtWords.last), lastDay);
  await userEvent.click(closure.getByRole("button", { name: courtWords.closeCourt(4) }));
}

export const ClosureAdded: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [CLOSE]: { status: 201, body: { id: "00000000-0000-4000-8000-000000c80002" } } }),
  play: async (context) => {
    await closeFour(context);
    await expect(await context.canvas.findByRole("status")).toHaveTextContent(courtName(4));
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?court=4&notice=closures.saved`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/courts/{courtId}/closures", {
      params: { path: { clubId: RIVERSIDE.id, courtId: CLUB_COURTS[3].id } },
      body: { firstDay: "2027-01-04", lastDay: null },
    });
    await expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE);
  },
};

export const ClosureRefused: Story = {
  render: landing,
  play: async (context) => {
    await closeFour(context, "2027-01-03");
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(
      closureNotices.words.refused.invalid.title + closureNotices.words.refused.invalid.description,
    );
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?notice=closures.invalid`);
    await expect(apiCall).not.toHaveBeenCalled();
  },
};

export const ClosureRemoved: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [REMOVE_CLOSURE]: { status: 204 } }),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: courtWords.edit(6) }));
    const six = within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: courtName(6) }));
    await userEvent.click(six.getByRole("button", { name: `${courtWords.remove} ${courtWords.closure("14–20 December")}` }));
    await expect(await canvas.findByRole("status")).toHaveTextContent(courtName(6));
    await expect(redirect).toHaveBeenCalledWith(`${CLUB_PAGE}?court=6&notice=closures.removed`);
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/clubs/{clubId}/courts/{courtId}/closures/{closureId}", {
      params: { path: { clubId: RIVERSIDE.id, courtId: CLUB_COURTS[5].id, closureId: CLUB_COURTS[5].closures[0].id } },
    });
    await expect(revalidatePath).toHaveBeenCalledWith(CLUB_PAGE);
  },
};

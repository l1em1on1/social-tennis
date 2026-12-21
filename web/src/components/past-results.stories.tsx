import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, waitFor, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { PastResultsPreview, PastResultsSaved, PastResultsUploadForm } from "./past-results";

type Summary = components["schemas"]["PastResultsSummary"];

const CLUB = "00000000-0000-4000-8000-0000000000c1";
const PAGE = `/admin/clubs/${CLUB}/past-results`;

const CHRIS = "00000000-0000-4000-8000-0000000000b4";

/** What an Admin's upload read: most rows, a name two players share, two new names, and two rows it couldn't. */
const READ: Summary = {
  id: "00000000-0000-4000-8000-0000000005a2",
  uploadedAt: "2026-11-19T18:40:00Z",
  counted: 430,
  from: "2025-11-21",
  to: "2026-11-13",
  names: 25,
  matched: 22,
  sharedNames: [
    {
      name: "Chris Taylor",
      players: [
        { playerId: CHRIS, name: "Chris Taylor", email: "chris.taylor@example.com", level: 2 },
        { playerId: "00000000-0000-4000-8000-0000000000b9", name: "chris taylor", email: null, level: null },
      ],
    },
  ],
  newNames: ["Dee Hart", "Fin Hollis"],
  refused: [
    { sheet: "Doubles", row: 52, reason: "SamePersonTwice" },
    { sheet: "Singles", row: 9, reason: "ScoreMissing" },
  ],
};

/** What the ratings count, saved: every name a player's. */
const SAVED: Summary = { ...READ, matched: 25, sharedNames: [], newNames: [] };

const meta = {
  title: "Admin/PastResults",
  component: PastResultsPreview,
  args: { clubId: CLUB, preview: READ, replaces: false },
} satisfies Meta<typeof PastResultsPreview>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A preview to look over before saving: what was read, whose names match, whose a shared name is, a level for each new
 * name, and the rows that weren't read.
 */
export const Preview: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("430 results, from 21 Nov 2025 to 13 Nov 2026.")).toBeVisible();
    await expect(canvas.getByText(/22 names match a player of the club\. 2 names are new: saving adds each/)).toBeVisible();
    const pick = canvas.getByRole("group", { name: "Which Chris Taylor?" });
    await expect(within(pick).getByRole("radio", { name: /chris\.taylor@example\.com · level 2/ })).toBeRequired();
    await expect(within(pick).getByRole("radio", { name: /not given to anyone yet · no level/ })).toBeVisible();
    for (const name of READ.newNames) {
      const label = canvas.getByText(name);
      await expect(label.clientWidth).toBeGreaterThan(0);
      await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
    }
    await expect(canvas.getByRole("combobox", { name: "Dee Hart" })).toHaveValue("");
    await userEvent.click(canvas.getByText("2 rows we couldn't read"));
    await expect(canvas.getByText("Doubles results, row 52: the same name's in twice")).toBeVisible();
    await expect(canvas.getByText("Singles results, row 9: the score's missing")).toBeVisible();
  },
};

/** One saved already: saving this one replaces it. */
export const PreviewReplacing: Story = {
  args: { replaces: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Saving replaces the results saved before/)).toBeVisible();
  },
};

/** A file with nothing in it that could be read. */
export const PreviewOfNothing: Story = {
  args: { preview: { ...READ, counted: 0, from: null, to: null, names: 0, matched: 0, sharedNames: [], newNames: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("No results we could read.")).toBeVisible();
  },
};

/** The results the ratings count, with the way to remove them. */
export const Saved: Story = {
  args: { preview: SAVED },
  render: ({ clubId, preview }) => <PastResultsSaved clubId={clubId} saved={preview} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Saved results" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Remove past results" })).toBeVisible();
  },
};

/** None saved yet. */
export const NoneSaved: Story = {
  render: ({ clubId }) => <PastResultsSaved clubId={clubId} saved={null} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/None yet/)).toBeVisible();
  },
};

/** The upload form: a file input that takes an .xlsx, as a plain form. */
export const UploadForm: Story = {
  render: ({ clubId }) => <PastResultsUploadForm clubId={clubId} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("The club's spreadsheet")).toHaveAttribute("type", "file");
    await expect(canvas.getByRole("button", { name: "Check the file" })).toBeVisible();
  },
};

/*
 * The real actions (ADR-0042), with the API's reply scripted. The page shows where each lands, and is snapshotted from
 * e2e, so these take no snapshot.
 */
const noSnapshot = { chromatic: { disableSnapshot: true } };
const UPLOAD = "POST /clubs/{clubId}/past-results";
const SAVE = "PUT /clubs/{clubId}/past-results/{uploadId}";
const REMOVE = "DELETE /clubs/{clubId}/past-results/{uploadId}";
/**
 * Chooses a file in the form, as the browser's file picker would. Set on the input itself: user-event's `upload` fakes
 * the input's files, which a real browser's form data doesn't read.
 */
function chooseFile(input: HTMLElement) {
  const chosen = new DataTransfer();
  chosen.items.add(
    new File([new Uint8Array([0x50, 0x4b, 3, 4])], "results.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  (input as HTMLInputElement).files = chosen.files;
}

/** Uploaded: the file goes to the API as a form, and the page comes back with the preview to look over. */
export const Uploaded: Story = {
  render: UploadForm.render,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [UPLOAD]: { status: 201, body: { id: READ.id } } }),
  play: async ({ canvas, userEvent }) => {
    chooseFile(canvas.getByLabelText("The club's spreadsheet"));
    await userEvent.click(canvas.getByRole("button", { name: "Check the file" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(PAGE));
    await expect(apiCall).toHaveBeenCalledWith(
      "POST",
      "/clubs/{clubId}/past-results",
      expect.objectContaining({ params: { path: { clubId: CLUB } }, body: { file: expect.any(File) } }),
    );
    await expect(revalidatePath).toHaveBeenCalledWith(PAGE, "page");
  },
};

/** Sent with no file chosen: the same notice, without asking the API. */
export const UploadWithNoFile: Story = {
  render: UploadForm.render,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({}),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Check the file" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.file`));
    await expect(apiCall).not.toHaveBeenCalled();
  },
};

/** A file the API can't read: the page says what a file needs, and nothing refreshes. */
export const UploadRefused: Story = {
  render: UploadForm.render,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [UPLOAD]: { status: 400, body: { errors: { file: ["This isn't an .xlsx file we can read."] } } } }),
  play: async ({ canvas, userEvent }) => {
    chooseFile(canvas.getByLabelText("The club's spreadsheet"));
    await userEvent.click(canvas.getByRole("button", { name: "Check the file" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.file`));
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/past-results", expect.anything());
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** Picks whose Chris Taylor is, and gives Dee Hart level 3, as the Admin would before saving. */
async function decide({ canvas, userEvent }: Parameters<NonNullable<Story["play"]>>[0]) {
  await userEvent.click(within(canvas.getByRole("group", { name: "Which Chris Taylor?" })).getByRole("radio", { name: /chris\.taylor@/ }));
  await userEvent.selectOptions(canvas.getByRole("combobox", { name: "Dee Hart" }), "3");
  await userEvent.click(canvas.getByRole("button", { name: "Save these results" }));
}

/** Saved: the preview by its id, with whose the shared name is and the levels given, and the page says so. */
export const SavedIt: Story = {
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [SAVE]: { status: 204 } }),
  play: async (context) => {
    await decide(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.saved`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/past-results/{uploadId}", {
      params: { path: { clubId: CLUB, uploadId: READ.id } },
      body: { levels: [{ name: "Dee Hart", level: 3 }], picks: [{ name: "Chris Taylor", playerId: CHRIS }] },
    });
  },
};

/** A name became shared since the page was read: back to the page, to pick. */
export const SaveRefused: Story = {
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [SAVE]: { status: 409, body: { type: "shared-name-not-picked" } } }),
  play: async (context) => {
    await decide(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.shared-name-not-picked`));
  },
};

/** Discarded: the preview is removed, and the page says nothing was saved. */
export const Discarded: Story = {
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [REMOVE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.discarded`));
  },
};

/** The saved results removed, from the sheet that asks first. */
export const Removed: Story = {
  render: Saved.render,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [REMOVE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove past results" }));
    const sheet = await canvas.findByRole("dialog");
    await userEvent.click(within(sheet).getByRole("button", { name: "Remove past results" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.removed`));
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/clubs/{clubId}/past-results/{uploadId}", {
      params: { path: { clubId: CLUB, uploadId: READ.id } },
    });
  },
};

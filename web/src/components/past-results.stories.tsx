import { nameMatchWords, uploadWords } from "@/words/past-upload";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState, type ComponentProps, type ReactNode } from "react";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, fn, waitFor, within } from "storybook/test";
import type { components } from "@/lib/api/schema";
import { pastWords } from "@/words/past-results";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { PastResultsPreview, PastResultsSaved, PastResultsUploadForm } from "./past-results";

type Summary = components["schemas"]["PastResultsSummary"];

const CLUB = "00000000-0000-4000-8000-0000000000c1";
const PAGE = `/admin/clubs/${CLUB}/past-results`;

const CHRIS = "00000000-0000-4000-8000-0000000000b4";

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

const DEIRDRE = "00000000-0000-4000-8000-0000000000b7";

const PLAYERS = [
  { playerId: "00000000-0000-4000-8000-0000000000b2", name: "Alex Morgan", email: "alex.morgan@example.com", level: 3 },
  { playerId: DEIRDRE, name: "Deirdre Hart", email: "deirdre.hart@example.com", level: 2 },
  { playerId: "00000000-0000-4000-8000-0000000000b8", name: "Finn Holis", email: null, level: null },
  { playerId: "00000000-0000-4000-8000-0000000000ba", name: "Joe Hollis", email: "joe.hollis@example.com", level: 4 },
];

const SAVED: Summary = { ...READ, matched: 25, sharedNames: [], newNames: [] };

const meta = {
  title: "Admin/PastResults",
  component: PastResultsPreview,
  args: { clubId: CLUB, preview: READ, players: PLAYERS, earlierPicks: [], replaces: false },
} satisfies Meta<typeof PastResultsPreview>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Preview: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText("430 results, from 21 Nov 2025 to 13 Nov 2026.")).toBeVisible();
    await expect(canvas.getByText(/22 names match a player of the club\. 2 names are new to us/)).toBeVisible();
    const pick = canvas.getByRole("group", { name: "Which Chris Taylor?" });
    await expect(within(pick).getByRole("radio", { name: /chris\.taylor@example\.com · level 2/ })).toBeRequired();
    await expect(within(pick).getByRole("radio", { name: /not given to anyone yet · no level/ })).toBeVisible();
    for (const name of READ.newNames) {
      const label = canvas.getByText(nameMatchWords.levelOf(name));
      await expect(label.clientWidth).toBeGreaterThan(0);
      await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
    }
    await expect(canvas.getByRole("combobox", { name: nameMatchWords.levelOf("Dee Hart") })).toHaveValue("");
    await userEvent.click(canvas.getByText("2 rows we couldn't read"));
    await expect(canvas.getByText("Doubles results, row 52: the same name's in twice")).toBeVisible();
    await expect(canvas.getByText("Singles results, row 9: the score's missing")).toBeVisible();
  },
};

export const PreviewReplacing: Story = {
  args: { replaces: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(pastWords.replaceClub)).toBeVisible();
  },
};

export const PreviewOfNothing: Story = {
  args: { preview: { ...READ, counted: 0, from: null, to: null, names: 0, matched: 0, sharedNames: [], newNames: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(uploadWords.unreadable)).toBeVisible();
  },
};

export const Saved: Story = {
  args: { preview: SAVED },
  render: ({ clubId, preview }) => <PastResultsSaved clubId={clubId} saved={preview} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: uploadWords.saved })).toBeVisible();
    await expect(canvas.getByRole("button", { name: uploadWords.removeResults })).toBeVisible();
  },
};

export const NoneSaved: Story = {
  render: ({ clubId }) => <PastResultsSaved clubId={clubId} saved={null} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText(uploadWords.none)).toBeVisible();
  },
};

export const UploadForm: Story = {
  render: ({ clubId }) => <PastResultsUploadForm clubId={clubId} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText(uploadWords.file)).toHaveAttribute("type", "file");
    await expect(canvas.getByRole("button", { name: uploadWords.check })).toBeVisible();
  },
};

const UPLOAD = "POST /clubs/{clubId}/past-results";
const SAVE = "PUT /clubs/{clubId}/past-results/{uploadId}";
const REMOVE = "DELETE /clubs/{clubId}/past-results/{uploadId}";
/**
 * Chooses a file in the form, as the browser's file picker would. Set on the input itself: user-event's `upload` fakes
 * the input's files, which a real browser's form data doesn't read.
 */
function chooseFile(input: HTMLElement): void {
  const chosen = new DataTransfer();
  chosen.items.add(
    new File([new Uint8Array([0x50, 0x4b, 3, 4])], "results.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  (input as HTMLInputElement).files = chosen.files;
}

export const Uploaded: Story = {
  render: UploadForm.render,
  beforeEach: () => scriptApi({ [UPLOAD]: { status: 201, body: { id: READ.id } } }),
  play: async ({ canvas, userEvent }) => {
    chooseFile(canvas.getByLabelText(uploadWords.file));
    await userEvent.click(canvas.getByRole("button", { name: uploadWords.check }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(PAGE));
    await expect(apiCall).toHaveBeenCalledWith(
      "POST",
      "/clubs/{clubId}/past-results",
      expect.objectContaining({ params: { path: { clubId: CLUB } }, body: { file: expect.any(File) } }),
    );
    await expect(revalidatePath).toHaveBeenCalledWith(PAGE, "page");
  },
};

export const UploadWithNoFile: Story = {
  render: UploadForm.render,
  beforeEach: () => scriptApi({}),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: uploadWords.check }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.file`));
    await expect(apiCall).not.toHaveBeenCalled();
  },
};

export const UploadRefused: Story = {
  render: UploadForm.render,
  beforeEach: () => scriptApi({ [UPLOAD]: { status: 400, body: { errors: { file: ["This isn't an .xlsx file we can read."] } } } }),
  play: async ({ canvas, userEvent }) => {
    chooseFile(canvas.getByLabelText(uploadWords.file));
    await userEvent.click(canvas.getByRole("button", { name: uploadWords.check }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.file`));
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/past-results", expect.anything());
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

const JOE = "Joe Hollis (joe.hollis@example.com)";

async function pickJoe({ canvas, userEvent }: Parameters<NonNullable<Story["play"]>>[0], button: string): Promise<void> {
  await userEvent.click(canvas.getByRole("button", { name: button }));
  const sheet = within(await canvas.findByRole("dialog", { name: nameMatchWords.who("Fin Hollis") }));
  // Closest first: two words nearly the same, then one. Everyone's in the page once, however many names there are.
  const member = sheet.getByRole("combobox", { name: nameMatchWords.member });
  const similar = within(within(member).getByRole("group", { name: nameMatchWords.similar })).getAllByRole("option");
  await expect(similar.map((option) => option.textContent)).toEqual(["Finn Holis (from past results)", JOE]);
  await expect(canvas.getAllByRole("option", { name: JOE, hidden: true })).toHaveLength(1);
  await userEvent.selectOptions(member, JOE);
  await userEvent.click(sheet.getByRole("button", { name: nameMatchWords.same }));
  await expect(canvas.getByText(uploadWords.is(JOE))).toBeVisible();
}

async function decide({ canvas, userEvent }: Parameters<NonNullable<Story["play"]>>[0]): Promise<void> {
  await userEvent.click(within(canvas.getByRole("group", { name: "Which Chris Taylor?" })).getByRole("radio", { name: /chris\.taylor@/ }));
  await userEvent.selectOptions(canvas.getByRole("combobox", { name: nameMatchWords.levelOf("Dee Hart") }), "3");
  await userEvent.click(canvas.getByRole("button", { name: uploadWords.saveResults }));
}

export const SavedIt: Story = {
  beforeEach: () => scriptApi({ [SAVE]: { status: 204 } }),
  play: async (context) => {
    await decide(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.saved`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/past-results/{uploadId}", {
      params: { path: { clubId: CLUB, uploadId: READ.id } },
      body: {
        levels: [
          { name: "Dee Hart", level: 3 },
          { name: "Fin Hollis", level: null },
        ],
        picks: [{ name: "Chris Taylor", playerId: CHRIS }],
      },
    });
  },
};

export const GivenToAMember: Story = {
  beforeEach: () => scriptApi({ [SAVE]: { status: 204 } }),
  play: async (context) => {
    const { canvas, userEvent } = context;
    await userEvent.selectOptions(canvas.getByRole("combobox", { name: nameMatchWords.levelOf("Fin Hollis") }), "2");
    await pickJoe(context, nameMatchWords.alreadyLabel("Fin Hollis"));
    await expect(canvas.queryByRole("combobox", { name: nameMatchWords.levelOf("Fin Hollis") })).toBeNull();
    await decide(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.saved`));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}/past-results/{uploadId}", {
      params: { path: { clubId: CLUB, uploadId: READ.id } },
      body: {
        levels: [{ name: "Dee Hart", level: 3 }],
        picks: [
          { name: "Chris Taylor", playerId: CHRIS },
          { name: "Fin Hollis", playerId: PLAYERS[3].playerId },
        ],
      },
    });
  },
};

export const PickedBefore: Story = {
  args: {
    replaces: true,
    earlierPicks: [
      { name: "dee hart", playerId: DEIRDRE },
      { name: "chris taylor", playerId: CHRIS },
    ],
  },
  beforeEach: () => scriptApi({ [SAVE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByText(uploadWords.is("Deirdre Hart (deirdre.hart@example.com)"))).toBeVisible();
    await expect(canvas.getByRole("radio", { name: /chris\.taylor@/ })).toBeChecked();
    await userEvent.click(canvas.getByRole("button", { name: uploadWords.saveResults }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.saved`));
    await expect(apiCall).toHaveBeenCalledWith(
      "PUT",
      "/clubs/{clubId}/past-results/{uploadId}",
      expect.objectContaining({
        body: {
          levels: [{ name: "Fin Hollis", level: null }],
          picks: [
            { name: "Chris Taylor", playerId: CHRIS },
            { name: "Dee Hart", playerId: DEIRDRE },
          ],
        },
      }),
    );
  },
};

export const SomeoneNewAfterAll: Story = {
  args: { earlierPicks: [{ name: "Dee Hart", playerId: DEIRDRE }] },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: uploadWords.changeLabel("Dee Hart") }));
    const sheet = within(await canvas.findByRole("dialog", { name: nameMatchWords.who("Dee Hart") }));
    await expect(sheet.getByRole("combobox", { name: nameMatchWords.member })).toHaveValue(DEIRDRE);
    await userEvent.click(sheet.getByRole("button", { name: uploadWords.someoneNew }));
    await expect(canvas.getByRole("combobox", { name: nameMatchWords.levelOf("Dee Hart") })).toBeVisible();
  },
};

function LinkedMeanwhile(args: ComponentProps<typeof PastResultsPreview>): ReactNode {
  const [linked, setLinked] = useState(false);
  return (
    <>
      <PastResultsPreview
        {...args}
        preview={{ ...READ, newNames: linked ? READ.newNames : ["Fin Hollis"] }}
        earlierPicks={linked ? [{ name: "Dee Hart", playerId: DEIRDRE }] : []}
      />
      <button type="button" onClick={() => setLinked(true)}>
        Link Dee Hart
      </button>
    </>
  );
}

/** The refused save's fresh page, in the form still there from before. */
export const LinkedSinceItWasRead: Story = {
  render: (args) => <LinkedMeanwhile {...args} />,
  play: async (context) => {
    const { canvas, userEvent } = context;
    await pickJoe(context, nameMatchWords.alreadyLabel("Fin Hollis"));
    await userEvent.click(canvas.getByRole("button", { name: "Link Dee Hart" }));
    await expect(canvas.getByText(uploadWords.is("Deirdre Hart (deirdre.hart@example.com)"))).toBeVisible();
    await expect(canvas.getByText(uploadWords.is(JOE))).toBeVisible();
  },
};

/** Set without an event, as React sees a choice made before it has loaded. */
export const ChosenWhileLoading: Story = {
  args: { earlierPicks: [{ name: "Chris Taylor", playerId: CHRIS }] },
  play: async (context) => {
    const { canvas } = context;
    const other = canvas.getByRole<HTMLInputElement>("radio", { name: /not given to anyone yet/ });
    const level = canvas.getByRole<HTMLSelectElement>("combobox", { name: nameMatchWords.levelOf("Dee Hart") });
    other.checked = true;
    level.value = "4";
    await pickJoe(context, nameMatchWords.alreadyLabel("Fin Hollis"));
    await expect(other).toBeChecked();
    await expect(level).toHaveValue("4");
  },
};

export const PickedSomeoneWhoLeft: Story = {
  args: { earlierPicks: [{ name: "Dee Hart", playerId: "00000000-0000-4000-8000-0000000000bb" }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("combobox", { name: nameMatchWords.levelOf("Dee Hart") })).toBeVisible();
  },
};

const SOCIAL = { id: "00000000-0000-4000-8000-0000000000d1", name: "Friday mornings" };

export const SocialOverlap: Story = {
  args: { social: SOCIAL, replaces: true },
  beforeEach: () => scriptApi({ [SAVE]: { status: 409, body: { type: "past-results-overlap" } } }),
  play: async (context) => {
    await expect(context.canvas.getByText(pastWords.save({ name: SOCIAL.name, replaces: true }))).toBeVisible();
    await decide(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?socialId=${SOCIAL.id}&notice=past-results.past-results-overlap`));
    await expect(apiCall).toHaveBeenCalledWith(
      "PUT",
      "/clubs/{clubId}/past-results/{uploadId}",
      expect.objectContaining({
        params: { path: { clubId: CLUB, uploadId: READ.id }, query: { socialId: SOCIAL.id } },
      }),
    );
  },
};

export const SaveRefused: Story = {
  beforeEach: () => scriptApi({ [SAVE]: { status: 409, body: { type: "same-player-twice" } } }),
  play: async (context) => {
    await decide(context);
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.same-player-twice`));
  },
};

/**
 * React resets a form once its action finishes, a refused save's too. Storybook mounts a story again on a redirect, so
 * here the action finishes without one: there's no such club.
 */
export const PicksKeptUnsaved: Story = {
  args: {
    clubId: "none",
    earlierPicks: [
      { name: "Chris Taylor", playerId: "00000000-0000-4000-8000-0000000000b9" },
      { name: "Fin Hollis", playerId: DEIRDRE },
    ],
  },
  play: async (context) => {
    const { canvas } = context;
    const reset = fn();
    await expect(canvas.getByRole("radio", { name: /not given to anyone yet/ })).toBeChecked();
    await pickJoe(context, uploadWords.changeLabel("Fin Hollis"));
    const form = canvas.getByRole("button", { name: uploadWords.saveResults }).closest("form")!;
    form.addEventListener("reset", reset);
    await decide(context);
    await waitFor(() => expect(reset).toHaveBeenCalled());
    await expect(canvas.getByRole("radio", { name: /chris\.taylor@/ })).toBeChecked();
    await expect(new FormData(form).get("pick-2")).toBe(PLAYERS[3].playerId);
    await expect(canvas.getByRole("combobox", { name: nameMatchWords.levelOf("Dee Hart") })).toHaveValue("3");
  },
};

export const Discarded: Story = {
  beforeEach: () => scriptApi({ [REMOVE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: uploadWords.discard }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.discarded`));
  },
};

export const Removed: Story = {
  render: Saved.render,
  beforeEach: () => scriptApi({ [REMOVE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: uploadWords.removeResults }));
    const sheet = await canvas.findByRole("dialog");
    await userEvent.click(within(sheet).getByRole("button", { name: uploadWords.removeResults }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=past-results.removed`));
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/clubs/{clubId}/past-results/{uploadId}", {
      params: { path: { clubId: CLUB, uploadId: READ.id } },
    });
  },
};

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { AdminRefusal } from "@/app/(app)/admin/notices";
import { renameClub } from "@/lib/actions";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { ClubNameForm } from "./club-name-form";

const meta = {
  title: "Forms/ClubNameForm",
  component: ClubNameForm,
  args: { id: "club-name", submitLabel: "Create club" },
} satisfies Meta<typeof ClubNameForm>;
export default meta;
type Story = StoryObj<typeof meta>;

const CLUB = "00000000-0000-4000-8000-000000000001";

export const Create: Story = {};

export const Rename: Story = {
  // An id the API could have issued: the real `renameClub` sends nothing for one that isn't (#288).
  args: { submitLabel: "Save name", club: { id: CLUB, name: "Riverside Tennis Club" } },
};

/** From the press until the server answers, which here it never does: nothing is scripted. */
export const Saving: Story = {
  args: Rename.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save name" }));
    await canvas.findByRole("button", { name: "Saving…" });
  },
};

/*
 * The real `createClub` and `renameClub` (#288, ADR-0042), with the API's reply scripted. Where a refusal lands is the
 * Admin page's to show, so a story renders what the page reads from the query it's sent back with, through the page's
 * own `AdminRefusal`. The Admin page is snapshotted from e2e, so these take no snapshot.
 */
const CREATE = "POST /clubs";
const RENAME = "PUT /clubs/{clubId}";
const noSnapshot = { chromatic: { disableSnapshot: true } };
/** The API's 400 for a name it won't take: a validation problem, whose `type` has no words of its own here. */
const NAME_REFUSED = {
  status: 400,
  body: { type: "https://tools.ietf.org/html/rfc9110#section-15.5.1", errors: { Name: ["The name can't be blank."] } },
};
const SAYS_NAME_REFUSED = /^That club name didn't workType a name of up to 200 characters, then try again\.$/;

/** A page's query, as Next.js hands it to the page it redirected to. */
const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/**
 * Where the action landed, as the Admin page shows it: Storybook's redirect boundary pushes the action's `redirect`
 * to the router, then mounts the story again, which reads that query through the page's own `AdminRefusal`.
 */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <AdminRefusal query={queryOf(landed)} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <ClubNameForm {...args} />
  </div>
);

/** Created: the whole app refreshes, then Admin comes back, saying nothing. */
export const Created: Story = {
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [CREATE]: { status: 201, body: { id: CLUB, name: "Hilltop Tennis Club" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Club name"), "Hilltop Tennis Club");
    await userEvent.click(canvas.getByRole("button", { name: "Create club" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/admin"));
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs", expect.objectContaining({ body: { name: "Hilltop Tennis Club" } }));
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(mocked(revalidatePath).mock.invocationCallOrder[0]).toBeLessThan(mocked(redirect).mock.invocationCallOrder[0]);
  },
};

/** The API refused the name: Admin says what it takes, and nothing refreshes. */
export const CreateRefused: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [CREATE]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Club name"), "   ");
    await userEvent.click(canvas.getByRole("button", { name: "Create club" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(SAYS_NAME_REFUSED);
    await expect(redirect).toHaveBeenCalledWith("/admin?notice=clubs.name");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** Renamed: as for a Club created. */
export const Renamed: Story = {
  args: Rename.args,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [RENAME]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(canvas.getByLabelText("Club name"));
    await userEvent.type(canvas.getByLabelText("Club name"), "Valley Tennis Club");
    await userEvent.click(canvas.getByRole("button", { name: "Save name" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/admin"));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}", {
      params: { path: { clubId: CLUB } },
      body: { name: "Valley Tennis Club" },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** The API refused the new name: Admin says what it takes, as for a Club created. */
export const RenameRefused: Story = {
  args: Rename.args,
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [RENAME]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save name" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(SAYS_NAME_REFUSED);
    await expect(redirect).toHaveBeenCalledWith("/admin?notice=clubs.name");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** A Club id the API couldn't have issued (ADR-0027), as a form changed by hand: nothing is sent, and Admin says so. */
export const NotAClubId: Story = {
  args: Rename.args,
  parameters: noSnapshot,
  play: async () => {
    const form = new FormData();
    form.set("clubId", "../users");
    form.set("name", "Valley Tennis Club");
    // Called as the form would, since `redirect` throws.
    await expect(renameClub(form)).rejects.toThrow("NEXT_REDIRECT");
    await expect(redirect).toHaveBeenCalledWith("/admin?notice=clubs.name");
    await expect(apiCall).not.toHaveBeenCalled();
  },
};

import { adminWords, clubNotices } from "@/words/admin";
import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { AdminNotice } from "@/app/(app)/admin/notices";
import { queryOf } from "@/lib/__mocks__/landed";
import { renameClub } from "@/lib/actions/admin";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { ClubNameForm } from "./club-name-form";

const meta = {
  title: "Forms/ClubNameForm",
  component: ClubNameForm,
  args: { id: "club-name", submitLabel: adminWords.submit },
} satisfies Meta<typeof ClubNameForm>;
export default meta;
type Story = StoryObj<typeof meta>;

const CLUB = "00000000-0000-4000-8000-000000000001";

export const Create: Story = {};

export const Rename: Story = {
  // An id the API could have issued: the real `renameClub` sends nothing for one that isn't.
  args: { submitLabel: adminWords.save, club: { id: CLUB, name: "Riverside Tennis Club" } },
};

export const Saving: Story = {
  args: Rename.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: adminWords.save }));
    await canvas.findByRole("button", { name: adminWords.saving });
  },
};

const CREATE = "POST /clubs";
const RENAME = "PUT /clubs/{clubId}";
const NAME_REFUSED = {
  status: 400,
  body: { type: "https://tools.ietf.org/html/rfc9110#section-15.5.1", errors: { Name: ["The name can't be blank."] } },
};
const SAYS_NAME_REFUSED = clubNotices.words.refused.name.title + clubNotices.words.refused.name.description;

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <AdminNotice query={queryOf(landed)} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <ClubNameForm {...args} />
  </div>
);

export const Created: Story = {
  beforeEach: () => scriptApi({ [CREATE]: { status: 201, body: { id: CLUB, name: "Hilltop Tennis Club" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(adminWords.clubName), "Hilltop Tennis Club");
    await userEvent.click(canvas.getByRole("button", { name: adminWords.submit }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/admin"));
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs", expect.objectContaining({ body: { name: "Hilltop Tennis Club" } }));
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(mocked(revalidatePath).mock.invocationCallOrder[0]).toBeLessThan(mocked(redirect).mock.invocationCallOrder[0]);
  },
};

export const CreateRefused: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [CREATE]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(adminWords.clubName), "   ");
    await userEvent.click(canvas.getByRole("button", { name: adminWords.submit }));
    await expect((await canvas.findByRole("alert")).textContent).toBe(SAYS_NAME_REFUSED);
    await expect(redirect).toHaveBeenCalledWith("/admin?notice=clubs.name");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const Renamed: Story = {
  args: Rename.args,
  beforeEach: () => scriptApi({ [RENAME]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.clear(canvas.getByLabelText(adminWords.clubName));
    await userEvent.type(canvas.getByLabelText(adminWords.clubName), "Valley Tennis Club");
    await userEvent.click(canvas.getByRole("button", { name: adminWords.save }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/admin"));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/clubs/{clubId}", {
      params: { path: { clubId: CLUB } },
      body: { name: "Valley Tennis Club" },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const RenameRefused: Story = {
  args: Rename.args,
  render: landing,
  beforeEach: () => scriptApi({ [RENAME]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: adminWords.save }));
    await expect((await canvas.findByRole("alert")).textContent).toBe(SAYS_NAME_REFUSED);
    await expect(redirect).toHaveBeenCalledWith("/admin?notice=clubs.name");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const NotAClubId: Story = {
  args: Rename.args,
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

import type { ReactNode } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { welcomeNotices } from "@/app/(app)/notices";
import { playerFormWords as words, playerNotices, profileWords } from "@/words/profiles";
import { ErrorState } from "@/components/ui/states";
import { queryOf } from "@/lib/__mocks__/landed";
import { createPlayer } from "@/lib/actions/players";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { PlayerForm } from "./player-form";

const { add, edit } = profileWords.players;

const meta = {
  title: "Forms/PlayerForm",
  component: PlayerForm,
  args: { id: "player", label: "Your name", submitLabel: "Save name", from: "/" },
} satisfies Meta<typeof PlayerForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FirstSignIn: Story = {
  args: { hint: add.yourselfHint, submitLabel: "Save" },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText(words.gender.label)).toHaveValue("");
    await expect(canvas.getByLabelText(words.gender.label)).not.toBeRequired();
  },
};

export const AddWithDetails: Story = {
  args: { id: "new-player", label: add.nameLabel, submitLabel: add.submit, from: "/profiles" },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText(words.gender.label)).toBeVisible();
    await expect(canvas.queryByText(words.level.label)).toBeNull();
  },
};

export const Edit: Story = {
  args: {
    id: "edit-player",
    label: edit.nameLabel,
    submitLabel: edit.submit,
    from: "/profiles",
    player: {
      id: "p1",
      name: "Alex Junior",
      gender: "Male",
      clubs: [
        { id: "c1", name: "Riverside Tennis Club", level: 2 },
        { id: "c2", name: "Hillside Social Tennis", level: null },
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.level.label)).toBeVisible();
    await expect(canvas.getByText(words.level.atClub({ club: "Riverside Tennis Club", level: 2 }))).toBeVisible();
    await expect(canvas.getByText(words.level.atClub({ club: "Hillside Social Tennis", level: null }))).toBeVisible();
    await expect(canvas.getByText(words.level.hint)).toBeVisible();
    await expect(canvas.queryByRole("combobox", { name: words.level.label })).toBeNull();
  },
};

export const EditWithNoLevel: Story = {
  args: {
    ...Edit.args,
    player: { id: "p2", name: "Sam Lee", gender: null, clubs: [] },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(words.level.none)).toBeVisible();
  },
};

const PLAYER = "00000000-0000-4000-8000-0000000000a1";
const ADD = "POST /players";
const SAVE = "PUT /players/{playerId}";
const NAME_REFUSED = {
  status: 400,
  body: { type: "https://tools.ietf.org/html/rfc9110#section-15.5.1", errors: { Name: ["The name can't be blank."] } },
};

const said = ({ title, description }: { title: string; description: string }): string => `${title}${description}`;

function Landed(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  const query = typeof landed === "string" ? queryOf(landed) : {};
  const notice = playerNotices.read(query) ?? welcomeNotices.read(query);
  return notice ? <ErrorState {...notice.words} /> : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <PlayerForm {...args} />
  </div>
);

export const Added: Story = {
  args: AddWithDetails.args,
  beforeEach: () => scriptApi({ [ADD]: { status: 201, body: { id: PLAYER, name: "Sam Morgan" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(add.nameLabel), "Sam Morgan");
    await userEvent.selectOptions(canvas.getByLabelText(words.gender.label), "Female");
    await userEvent.click(canvas.getByRole("button", { name: add.submit }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/profiles"));
    await expect(apiCall).toHaveBeenCalledWith(
      "POST",
      "/players",
      expect.objectContaining({ body: { name: "Sam Morgan", gender: "Female" } }),
    );
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
    await expect(mocked(revalidatePath).mock.invocationCallOrder[0]).toBeLessThan(mocked(redirect).mock.invocationCallOrder[0]);
  },
};

export const NameRefused: Story = {
  args: AddWithDetails.args,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(add.nameLabel), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: add.submit }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent(said(playerNotices.words.refused.name));
    await expect(redirect).toHaveBeenCalledWith("/profiles?notice=players.name");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const AsManyAsYouMayAdd: Story = {
  args: AddWithDetails.args,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 409, body: { type: "player-limit" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText(add.nameLabel), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: add.submit }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent(said(playerNotices.words.refused["player-limit"]));
    await expect(redirect).toHaveBeenCalledWith("/profiles?notice=players.player-limit");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const WelcomeNameRefused: Story = {
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Your name"), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Save name" }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent(said(welcomeNotices.words.refused.name));
    await expect(redirect).toHaveBeenCalledWith("/?notice=welcome.name");
  },
};

export const NotAGenderOffered: Story = {
  args: AddWithDetails.args,
  play: async () => {
    const form = new FormData();
    form.set("from", "/profiles");
    form.set("name", "Sam Morgan");
    form.set("gender", "Other");
    // Called as the form would, since `redirect` throws.
    await expect(createPlayer(form)).rejects.toThrow("NEXT_REDIRECT");
    await expect(redirect).toHaveBeenCalledWith("/profiles?notice=players.name");
    await expect(apiCall).not.toHaveBeenCalled();
  },
};

export const Saved: Story = {
  args: { ...Edit.args, player: { id: PLAYER, name: "Alex Junior", gender: "Male", clubs: [] } },
  beforeEach: () => scriptApi({ [SAVE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText(words.gender.label), "");
    await userEvent.click(canvas.getByRole("button", { name: edit.submit }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/profiles"));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/players/{playerId}", {
      params: { path: { playerId: PLAYER } },
      body: { name: "Alex Junior", gender: null },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

export const SaveRefused: Story = {
  args: Saved.args,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: edit.submit }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(said(playerNotices.words.refused.name));
    await expect(redirect).toHaveBeenCalledWith("/profiles?notice=players.name");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

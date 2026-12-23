import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, waitFor } from "storybook/test";
import { welcomeNotices } from "@/app/(app)/notices";
import { playerNotices } from "@/app/(app)/profiles/notices";
import { ErrorState } from "@/components/ui/states";
import { createPlayer } from "@/lib/actions/players";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { PlayerForm } from "./player-form";

const meta = {
  title: "Forms/PlayerForm",
  component: PlayerForm,
  args: { id: "player", label: "Your name", submitLabel: "Save name", from: "/" },
} satisfies Meta<typeof PlayerForm>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The first sign-in asks the name and who they play as, which can wait. */
export const FirstSignIn: Story = {
  args: { hint: "It's the name other players see on ladders and scores.", submitLabel: "Save" },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Plays as")).toHaveValue("");
    await expect(canvas.getByLabelText("Plays as")).not.toBeRequired();
  },
};

/** Profiles asks the same to add another. Their Level is the club's to give, so it isn't asked. */
export const AddWithDetails: Story = {
  args: { id: "new-player", label: "Player's name", submitLabel: "Add player", from: "/profiles" },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText("Plays as")).toBeVisible();
    await expect(canvas.queryByText("Level")).toBeNull();
  },
};

/**
 * Editing: the name and gender change here, and the Level each Club gave is shown, not changed. Each Club gives its
 * own: this one's a 2 at one, and hasn't one yet at the other.
 */
export const Edit: Story = {
  args: {
    id: "edit-player",
    label: "Name",
    submitLabel: "Save",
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
    await expect(canvas.getByText("Level")).toBeVisible();
    await expect(canvas.getByText("Riverside Tennis Club: 2")).toBeVisible();
    await expect(canvas.getByText("Hillside Social Tennis: Not set yet")).toBeVisible();
    await expect(canvas.getByText(/Each club sets its own/)).toBeVisible();
    await expect(canvas.queryByRole("combobox", { name: "Level" })).toBeNull();
  },
};

/** A Player in no club yet, so with no Level. */
export const EditWithNoLevel: Story = {
  args: {
    ...Edit.args,
    player: { id: "p2", name: "Sam Lee", gender: null, clubs: [] },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Not set yet")).toBeVisible();
  },
};

/*
 * The real `createPlayer` and `updatePlayer` (ADR-0042), with the API's reply scripted. Where a refusal lands is
 * Profiles' or the welcome card's to show, so a story renders what the page reads from the query it's sent back with,
 * through the page's own declaration. Those words show elsewhere, so these take no snapshot.
 */
const PLAYER = "00000000-0000-4000-8000-0000000000a1";
const ADD = "POST /players";
const SAVE = "PUT /players/{playerId}";
const noSnapshot = { chromatic: { disableSnapshot: true } };
/** The API's 400 for a name it won't take: a validation problem, whose `type` has no words of its own here. */
const NAME_REFUSED = {
  status: 400,
  body: { type: "https://tools.ietf.org/html/rfc9110#section-15.5.1", errors: { Name: ["The name can't be blank."] } },
};

const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/**
 * Where the action landed, as Profiles or the welcome card shows it: Storybook's redirect boundary pushes the action's
 * `redirect` to the router, then mounts the story again, which reads that query through the page's declaration.
 */
function Landed() {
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

/** Added on Profiles: the whole app refreshes (the header's "Playing as"), then Profiles comes back, saying nothing. */
export const Added: Story = {
  args: AddWithDetails.args,
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [ADD]: { status: 201, body: { id: PLAYER, name: "Sam Morgan" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Player's name"), "Sam Morgan");
    await userEvent.selectOptions(canvas.getByLabelText("Plays as"), "Female");
    await userEvent.click(canvas.getByRole("button", { name: "Add player" }));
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

/** The API refused the name: Profiles says why, and nothing refreshes. */
export const NameRefused: Story = {
  args: AddWithDetails.args,
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Player's name"), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Add player" }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent(/^That didn't saveA name can't be blank, over 100 characters, or have a tab in it\./);
    await expect(redirect).toHaveBeenCalledWith("/profiles?notice=players.name");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** The login holds as many Players as one may add: the API's type travels, and Profiles says so. */
export const AsManyAsYouMayAdd: Story = {
  args: AddWithDetails.args,
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 409, body: { type: "player-limit" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Player's name"), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Add player" }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent(/^That's as many players as you can add yourselfAsk your club's manager to add anyone else\.$/);
    await expect(redirect).toHaveBeenCalledWith("/profiles?notice=players.player-limit");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** A name refused on Home's welcome card: Home says so, in the words Profiles uses for its own form. */
export const WelcomeNameRefused: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Your name"), "Sam Morgan");
    await userEvent.click(canvas.getByRole("button", { name: "Save name" }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent(/^That name didn't workType a name of up to 100 characters, without tabs, then try again\.$/);
    await expect(redirect).toHaveBeenCalledWith("/?notice=welcome.name");
  },
};

/** A gender the form doesn't offer: nothing is sent, and Profiles says why, as it does when the API refuses one. */
export const NotAGenderOffered: Story = {
  args: AddWithDetails.args,
  parameters: noSnapshot,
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

/** Changed: the whole app refreshes, then Profiles comes back without a refusal from before. */
export const Saved: Story = {
  args: { ...Edit.args, player: { id: PLAYER, name: "Alex Junior", gender: "Male", clubs: [] } },
  parameters: noSnapshot,
  beforeEach: () => scriptApi({ [SAVE]: { status: 204 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.selectOptions(canvas.getByLabelText("Plays as"), "");
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(redirect).toHaveBeenCalledWith("/profiles"));
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/players/{playerId}", {
      params: { path: { playerId: PLAYER } },
      body: { name: "Alex Junior", gender: null },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** The API refused the change: Profiles says why, as for a Player added. */
export const SaveRefused: Story = {
  args: Saved.args,
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [SAVE]: NAME_REFUSED }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(/^That didn't save/);
    await expect(redirect).toHaveBeenCalledWith("/profiles?notice=players.name");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import { expect, mocked, within } from "storybook/test";
import { WeekNotice, listNotices } from "@/app/(app)/manage/socials/[socialId]/weeks/[date]/notices";
import { addPlayerToSocialList } from "@/lib/actions";
import { apiCall, scriptApi, type ApiScript } from "@/lib/api/__mocks__/scripted";
import { SocialListAdd } from "./social-list-add";

const meta = {
  title: "Socials/SocialListAdd",
  component: SocialListAdd,
  args: {
    socialId: "00000000-0000-4000-8000-000000000051",
    date: "2026-11-26",
    clubName: "Riverside Tennis Club",
    guestsByLevel: false,
    addable: [
      { playerId: "00000000-0000-4000-8000-0000000000b2", name: "Sam Morgan", email: "alex.morgan@example.com" },
      { playerId: "00000000-0000-4000-8000-0000000000b9", name: "Tom Okafor", email: "tom.okafor@example.com" },
    ],
  },
} satisfies Meta<typeof SocialListAdd>;
export default meta;
type Story = StoryObj<typeof meta>;
type Context = Parameters<NonNullable<Story["play"]>>[0];

/** One button under the list opens both forms in a sheet. */
async function openSheet({ canvas, canvasElement, userEvent }: Context) {
  await userEvent.click(canvas.getByRole("button", { name: "Add a member or a guest" }));
  return within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Add to the list" }));
}

/** An open week: a member who isn't In, whatever the limits, or a guest by name, with a rating if you like. */
export const MembersAndGuests: Story = {
  play: async (context) => {
    const sheet = await openSheet(context);
    await expect(sheet.getByRole("option", { name: "Sam Morgan (alex.morgan@example.com)" })).toBeInTheDocument();
    await expect(sheet.getByLabelText("A member")).toHaveAccessibleDescription(/even if the social isn't for their level or gender/);
    await context.userEvent.type(sheet.getByLabelText("A guest's name"), "Pat Visitor");
    await expect(sheet.getByLabelText("Their rating (optional)")).not.toBeRequired();
    await expect(sheet.getByRole("button", { name: "Add the guest" })).toBeVisible();
  },
};

/** The club uses ratings from results: a guest gets a level, if you know it, in place of a rating. */
export const GuestsByLevel: Story = {
  args: { guestsByLevel: true },
  play: async (context) => {
    const sheet = await openSheet(context);
    await expect(sheet.queryByLabelText("Their rating (optional)")).toBeNull();
    const level = sheet.getByLabelText("Their level (optional)");
    await expect(level).toHaveValue("");
    await expect(level).toHaveAccessibleDescription(/Not sure\? They count as level 1\./);
    await expect(
      within(level)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Not sure", "1", "2", "3", "4", "5"]);
  },
};

/** Everyone in the Club is In already: only a guest can be added. */
export const EveryoneIn: Story = {
  args: { addable: [] },
  play: async (context) => {
    const sheet = await openSheet(context);
    await expect(sheet.getByText("Every member of Riverside Tennis Club is on the list already.")).toBeVisible();
    await expect(sheet.queryByLabelText("A member")).toBeNull();
  },
};

/*
 * The real `addPlayerToSocialList` and `addGuestToSocialList` (ADR-0042), with the API's reply scripted. They land on
 * the week's page for its managers, which is snapshotted from e2e, so these render what it says above its cards, with
 * Sam on its list, and take no snapshot.
 */
const { socialId, date } = meta.args;
const [SAM] = meta.args.addable;
const PAGE = `/manage/socials/${socialId}/weeks/${date}`;
const ADD = "PUT /socials/{socialId}/sessions/{date}/list/players/{playerId}";
const ADD_GUEST = "POST /socials/{socialId}/sessions/{date}/list/guests";
const noSnapshot = { chromatic: { disableSnapshot: true } };

const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

/** Where the action landed, as the week's page reads the redirect's query. */
function Landed() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? (
    <div role="region" aria-label="Where it landed">
      <WeekNotice query={queryOf(landed)} ins={[SAM]} />
    </div>
  ) : null;
}

const landing: Story["render"] = (args) => (
  <div className="flex flex-col gap-4">
    <Landed />
    <SocialListAdd {...args} />
  </div>
);

async function addSam(context: Context) {
  const sheet = await openSheet(context);
  await context.userEvent.selectOptions(sheet.getByLabelText("A member"), SAM.playerId);
  await context.userEvent.click(sheet.getByRole("button", { name: "Add to the list" }));
}

async function addPat(context: Context) {
  const sheet = await openSheet(context);
  await context.userEvent.type(sheet.getByLabelText("A guest's name"), "Pat Visitor");
  await context.userEvent.type(sheet.getByLabelText("Their rating (optional)"), "3");
  await context.userEvent.click(sheet.getByRole("button", { name: "Add the guest" }));
}

async function addPatByLevel(context: Context) {
  const sheet = await openSheet(context);
  await context.userEvent.type(sheet.getByLabelText("A guest's name"), "Pat Visitor");
  await context.userEvent.selectOptions(sheet.getByLabelText("Their level (optional)"), "3");
  await context.userEvent.click(sheet.getByRole("button", { name: "Add the guest" }));
}

/** A member added: the whole app refreshes, and the page names them, from its list. */
export const MemberAdded: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 204 } }),
  play: async (context) => {
    await addSam(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Sam Morgan is on the list, at the end\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${SAM.playerId}&notice=list.added`);
    await expect(apiCall).toHaveBeenCalledWith("PUT", "/socials/{socialId}/sessions/{date}/list/players/{playerId}", {
      params: { path: { socialId, date, playerId: SAM.playerId } },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** A guest added: the page names them as they were typed. */
export const GuestAdded: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD_GUEST]: { status: 201, body: { id: "00000000-0000-4000-8000-000000000601" } } }),
  play: async (context) => {
    await addPat(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Pat Visitor is on the list, at the end\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?name=Pat%20Visitor&notice=list.guest-added`);
    await expect(apiCall).toHaveBeenCalledWith("POST", "/socials/{socialId}/sessions/{date}/list/guests", {
      params: { path: { socialId, date } },
      body: { name: "Pat Visitor", rating: 3 },
    });
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** A guest added by level: only the level goes, no rating. */
export const GuestAddedByLevel: Story = {
  args: { guestsByLevel: true },
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD_GUEST]: { status: 201, body: { id: "00000000-0000-4000-8000-000000000601" } } }),
  play: async (context) => {
    await addPatByLevel(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toHaveTextContent(
      /^Done! Pat Visitor is on the list, at the end\.$/,
    );
    await expect(apiCall).toHaveBeenCalledWith("POST", "/socials/{socialId}/sessions/{date}/list/guests", {
      params: { path: { socialId, date } },
      body: { name: "Pat Visitor", level: 3 },
    });
  },
};

/** The member, or the week, is gone: a lost race, back to the page, refreshed, saying nothing. */
export const MemberGone: Story = {
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi({ [ADD]: { status: 404 } }),
  play: async (context) => {
    await addSam(context);
    await expect(await context.canvas.findByRole("region", { name: "Where it landed" })).toBeEmptyDOMElement();
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?player=${SAM.playerId}`);
    await expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  },
};

/** Refused: back to the week's page, unrefreshed, saying why. */
const addRefused = (add: (context: Context) => Promise<void>, script: ApiScript, notice: string, says: RegExp): Story => ({
  parameters: noSnapshot,
  render: landing,
  beforeEach: () => scriptApi(script),
  play: async (context) => {
    await add(context);
    await expect(await context.canvas.findByRole("alert")).toHaveTextContent(says);
    await expect(redirect).toHaveBeenCalledWith(`${PAGE}?notice=list.${notice}`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
});

/** The API wouldn't take the guest's name or rating: the page says what it takes. */
export const GuestRefused = addRefused(
  addPat,
  { [ADD_GUEST]: { status: 400, body: { errors: { name: ["Give the guest a name."] } } } },
  "guest",
  /^That guest wasn't addedGive them a name of up to 100 characters, and a rating from 1 to 10,000, or none\.$/,
);

/** The API wouldn't take the guest's level: the page says what it takes, a level rather than a rating. */
export const GuestRefusedByLevel: Story = {
  ...addRefused(
    addPatByLevel,
    { [ADD_GUEST]: { status: 400, body: { errors: { level: ["A level is between 1 and 5."] } } } },
    "guest-level",
    /^That guest wasn't addedGive them a name of up to 100 characters, and a level from 1 to 5, or none\.$/,
  ),
  args: { guestsByLevel: true },
};

/** Another manager called the week off meanwhile: the API's type has words of its own. */
export const AddRefused = addRefused(
  addSam,
  { [ADD]: { status: 409, body: { type: "session-off" } } },
  "session-off",
  /^That didn't saveThis week's social is off, so its list stays as it is\. Bring it back first\.$/,
);

/** Refused by a type the page has no words for: things moved. */
export const AddChanged = addRefused(
  addSam,
  { [ADD]: { status: 409, body: { type: "something-new" } } },
  "changed",
  /^That didn't saveThings moved while you were looking\. Have a look and try again\.$/,
);

/**
 * Nobody picked (the browser asks for one first, so called as a form changed by hand would): nothing is sent, and the
 * page says to pick one.
 */
export const NobodyPicked: Story = {
  parameters: noSnapshot,
  play: async () => {
    const form = new FormData();
    form.set("socialId", socialId);
    form.set("date", date);
    await expect(addPlayerToSocialList(form)).rejects.toThrow();
    const landed = `${PAGE}?notice=list.pick`;
    await expect(redirect).toHaveBeenCalledWith(landed);
    await expect(apiCall).not.toHaveBeenCalled();
    await expect(listNotices.read(queryOf(landed))?.words).toEqual({
      title: "Nobody was added",
      description: "Pick a member from the list, then add them.",
    });
  },
};

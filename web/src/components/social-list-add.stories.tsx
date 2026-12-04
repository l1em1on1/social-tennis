import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { SocialListAdd } from "./social-list-add";

const meta = {
  title: "Socials/SocialListAdd",
  component: SocialListAdd,
  args: {
    socialId: "00000000-0000-4000-8000-000000000051",
    date: "2026-11-26",
    clubName: "Riverside Tennis Club",
    addable: [
      { playerId: "00000000-0000-4000-8000-0000000000b2", name: "Sam Morgan", email: "alex.morgan@example.com" },
      { playerId: "00000000-0000-4000-8000-0000000000b9", name: "Tom Okafor", email: "tom.okafor@example.com" },
    ],
  },
} satisfies Meta<typeof SocialListAdd>;
export default meta;
type Story = StoryObj<typeof meta>;
type Context = Parameters<NonNullable<Story["play"]>>[0];

/** One button under the list (#343) opens both forms in a sheet. */
async function openSheet({ canvas, canvasElement, userEvent }: Context) {
  await userEvent.click(canvas.getByRole("button", { name: "Add a member or a guest" }));
  return within(within(canvasElement.ownerDocument.body).getByRole("dialog", { name: "Add to the list" }));
}

/** An open week (#15): a member who isn't In, whatever the limits, or a guest by name, with a rating if you like. */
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

/** Everyone in the Club is In already: only a guest can be added. */
export const EveryoneIn: Story = {
  args: { addable: [] },
  play: async (context) => {
    const sheet = await openSheet(context);
    await expect(sheet.getByText("Every member of Riverside Tennis Club is on the list already.")).toBeVisible();
    await expect(sheet.queryByLabelText("A member")).toBeNull();
  },
};

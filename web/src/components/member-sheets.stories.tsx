import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { MemberSheets, RemoveButton, RoleButton } from "./member-sheets";

const CLUB = { id: "00000000-0000-4000-8000-0000000000a1", name: "Riverside" };
/** A parent's login, holding two Players, and a League manager's, holding one. */
const BENNETTS = {
  email: "jo@example.com",
  userId: "00000000-0000-4000-8000-0000000000b1",
  roles: [],
  names: ["Jo Bennett", "Max Bennett"],
};
const SAM = {
  email: "sam@example.com",
  userId: "00000000-0000-4000-8000-0000000000b2",
  roles: ["LeagueManager" as const],
  names: ["Sam Lee"],
};
const MANAGER = {
  email: "ann@example.com",
  userId: "00000000-0000-4000-8000-0000000000b3",
  roles: ["Manager" as const],
  names: ["Ann Cole"],
};
const MAX = { playerId: "00000000-0000-4000-8000-0000000000c2", name: "Max Bennett" };

const meta = {
  title: "Forms/MemberSheets",
  component: MemberSheets,
  args: {
    view: "",
    club: CLUB,
    children: (
      <ul>
        {[BENNETTS, SAM, MANAGER].map((login) => (
          <li key={login.email} className="flex items-center gap-2">
            <span className="flex-1">{login.email}</span>
            <RoleButton login={login} />
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="flex-1">{MAX.name}</span>
          <RemoveButton member={MAX} />
        </li>
      </ul>
    ),
  },
} satisfies Meta<typeof MemberSheets>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A page of members: one role sheet and one remove sheet, which each row's button opens with theirs. */
export const OneSheetOfEachKind: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await expect(canvas.queryByRole("button", { name: "Role for ann@example.com" })).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: "Role for jo@example.com" }));
    const bennetts = page.getByRole("dialog", { name: "Role for Jo Bennett, Max Bennett" });
    await expect(within(bennetts).getByRole("button", { name: /^Make league manager/ })).toBeVisible();
    await expect(within(bennetts).getByRole("button", { name: /^Make social manager/ })).toBeVisible();
    await userEvent.click(within(bennetts).getByRole("button", { name: "Close" }));

    await userEvent.click(canvas.getByRole("button", { name: "Role for sam@example.com" }));
    const sam = page.getByRole("dialog", { name: "Role for Sam Lee" });
    await expect(within(sam).queryByRole("button", { name: /^Make league manager/ })).toBeNull();
    await expect(within(sam).getByRole("button", { name: "Make social manager of Riverside (sam@example.com)" })).toBeVisible();
    await userEvent.click(within(sam).getByRole("button", { name: "Close" }));

    await userEvent.click(canvas.getByRole("button", { name: "Remove Max Bennett" }));
    const remove = page.getByRole("dialog", { name: "Remove Max Bennett?" });
    await expect(
      within(remove).getByText("Max Bennett won't be a member of Riverside any more. They can ask to join again."),
    ).toBeVisible();
    await expect(within(remove).getByRole("button", { name: "Remove from club" })).toBeVisible();
  },
};

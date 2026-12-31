import { closeWord } from "@/words/controls";
import { grantRole, roleAccount, memberActionWords } from "@/words/club-roles";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import { MemberSheets, RemoveButton, RoleButton } from "./member-sheets";

const CLUB = { id: "00000000-0000-4000-8000-0000000000a1", name: "Riverside" };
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

export const OneSheetOfEachKind: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    const page = within(canvasElement.ownerDocument.body);
    await expect(canvas.queryByRole("button", { name: memberActionWords.roleFor("ann@example.com") })).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: memberActionWords.roleFor("jo@example.com") }));
    const bennettAccount = roleAccount({ club: CLUB.name, email: BENNETTS.email });
    const bennetts = page.getByRole("dialog", { name: memberActionWords.roleFor("Jo Bennett, Max Bennett") });
    await expect(within(bennetts).getByRole("button", { name: `${grantRole("LeagueManager")} ${bennettAccount}` })).toBeVisible();
    await expect(within(bennetts).getByRole("button", { name: `${grantRole("SocialManager")} ${bennettAccount}` })).toBeVisible();
    await expect(within(bennetts).getByRole("button", { name: `${grantRole("CoachingManager")} ${bennettAccount}` })).toBeVisible();
    await userEvent.click(within(bennetts).getByRole("button", { name: closeWord }));

    await userEvent.click(canvas.getByRole("button", { name: memberActionWords.roleFor("sam@example.com") }));
    const samAccount = roleAccount({ club: CLUB.name, email: SAM.email });
    const sam = page.getByRole("dialog", { name: memberActionWords.roleFor("Sam Lee") });
    await expect(within(sam).queryByRole("button", { name: `${grantRole("LeagueManager")} ${samAccount}` })).toBeNull();
    await expect(within(sam).getByRole("button", { name: `${grantRole("SocialManager")} ${samAccount}` })).toBeVisible();
    await userEvent.click(within(sam).getByRole("button", { name: closeWord }));

    await userEvent.click(canvas.getByRole("button", { name: memberActionWords.removePlayer("Max Bennett") }));
    const remove = page.getByRole("dialog", { name: memberActionWords.confirmTitle("Max Bennett") });
    await expect(within(remove).getByText(memberActionWords.consequence({ name: "Max Bennett", club: CLUB.name }))).toBeVisible();
    await expect(within(remove).getByRole("button", { name: memberActionWords.confirm })).toBeVisible();
  },
};

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { allModes } from "../../.storybook/modes";
import { memberWords } from "@/words/members";
import { MemberLogins } from "./member-logins";

type Member = Parameters<typeof MemberLogins>[0]["members"][number];

const member = (n: number, name: string, email: string, more: Partial<Member> = {}): Member => ({
  playerId: `00000000-0000-4000-8000-0000000000c${n}`,
  userId: `00000000-0000-4000-8000-0000000000b${n}`,
  name,
  email,
  signedIn: true,
  gender: "Female",
  level: 3,
  doublesRating: null,
  singlesRating: null,
  roles: [],
  ...more,
});

const BENNETTS = "jo.bennett@example.com";

const meta = {
  title: "Manage/MemberLogins",
  component: MemberLogins,
  args: {
    club: { id: "00000000-0000-4000-8000-0000000000a1", name: "Riverside" },
    view: "",
    members: [
      member(1, "Jo Bennett", BENNETTS, { roles: ["LeagueManager", "SocialManager"] }),
      member(2, "Max Bennett", BENNETTS, { gender: null, level: null, roles: ["LeagueManager", "SocialManager"] }),
      member(3, "Ann Cole", "ann@example.com", { roles: ["Manager"] }),
      member(4, "Elizabeth Featherstonehaugh-Grant", "elizabeth.featherstonehaugh-grant@a-long-company-name.example.com", {
        signedIn: false,
        roles: ["LeagueManager", "SocialManager", "CoachingManager"],
      }),
      member(5, "Cat Ng", "cat@example.com"),
    ],
  },
} satisfies Meta<typeof MemberLogins>;
export default meta;
type Story = StoryObj<typeof meta>;

export const LongNamesBadgesAndAFamily: Story = {
  parameters: { chromatic: { disableSnapshot: false, modes: { light: allModes.light, wide: allModes.wide } } },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText(BENNETTS)).toHaveLength(1);
    await expect(canvas.getByRole("list", { name: memberWords.playersOf(BENNETTS) }).children).toHaveLength(2);
  },
};

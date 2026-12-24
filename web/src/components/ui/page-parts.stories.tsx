import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";
import { BackLink } from "./back-link";
import { Card } from "./card";
import { Note } from "./note";
import { Section } from "./section";
import { TextLink } from "./text-link";

/** The small parts every page is built from: the way back, a note, a heading inside a card and a link on its own line. */
const meta = { title: "UI/Page parts" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

/** Above the title: an arrow, and where it goes, 44px high to tap. */
export const WayBack: Story = {
  render: () => <BackLink href="/manage">Back to Manage</BackLink>,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "Back to Manage" }).getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  },
};

export const Notes: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => (
    <div className="flex flex-col gap-3">
      <Note>That&apos;s a wrap: the league&apos;s over.</Note>
      <Note tone="warning">Someone changed this score while you had it open.</Note>
      <Note compact>Bring a jumper: it&apos;s cold by the end.</Note>
    </div>
  ),
};

/** A heading, how many, a few quiet words, and what's under it. */
export const Sections: Story = {
  parameters: { chromatic: { disableSnapshot: false } },
  render: () => (
    <Card title="Thursday">
      <div className="flex flex-col gap-4">
        <Section id="playing" title="Playing" count={8} note="2 courts, of 3">
          <p className="text-sm">Alex, Jo, Nia and five more.</p>
        </Section>
        <Section id="join" title="Join link">
          <TextLink href="/profiles">Your usual week</TextLink>
        </Section>
      </div>
    </Card>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Playing (8) · 2 courts, of 3" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Your usual week" }).getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  },
};

import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ClubNameForm } from "./club-name-form";

const meta = {
  title: "Forms/ClubNameForm",
  component: ClubNameForm,
  args: { id: "club-name", submitLabel: "Create club" },
} satisfies Meta<typeof ClubNameForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Create: Story = {};

export const Rename: Story = {
  // An id the API could have issued: the real `renameClub` sends nothing for one that isn't (#288).
  args: { submitLabel: "Save name", club: { id: "00000000-0000-4000-8000-000000000001", name: "Riverside Tennis Club" } },
};

/** From the press until the server answers, which here it never does: nothing is scripted. */
export const Saving: Story = {
  args: Rename.args,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save name" }));
    await canvas.findByRole("button", { name: "Saving…" });
  },
};

import { manageWords } from "@/words/manage";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { expect, waitFor } from "storybook/test";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";
import { ResetJoinLink } from "./reset-join-link";

const CLUB = "00000000-0000-4000-8000-0000000000c1";

const meta = {
  title: "Manage/ResetJoinLink",
  component: ResetJoinLink,
  args: { clubId: CLUB },
} satisfies Meta<typeof ResetJoinLink>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AsksFirst: Story = {
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/join-link/reset": { status: 200, body: { code: "AbCdEfGhIjKlMnOpQrStUv" } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: manageWords.reset }));
    await expect(canvas.getByRole("dialog", { name: manageWords.resetTitle })).toHaveTextContent(manageWords.resetHint);
    await expect(apiCall).not.toHaveBeenCalled();
    await userEvent.click(canvas.getByRole("button", { name: manageWords.resetConfirm }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith(`/manage/clubs/${CLUB}`));
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/join-link/reset", { params: { path: { clubId: CLUB } } });
    await expect(await canvas.findByRole("button", { name: manageWords.reset })).toBeEnabled();
  },
};

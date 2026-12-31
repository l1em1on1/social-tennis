import { adminWords, clubNotices, removalNotices, roleNotices } from "@/words/admin";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import type { ReactNode } from "react";
import { expect, mocked, waitFor } from "storybook/test";
import { ClubsCard } from "@/app/(app)/admin/clubs-card";
import { AdminNotice } from "@/app/(app)/admin/notices";
import { SubmitButton } from "@/components/ui/submit-button";
import { queryOf } from "@/lib/__mocks__/landed";
import { deleteUser, revokeAdmin } from "@/lib/actions/admin";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";

/**
 * Admin actions and the notices they show after redirecting (ADR-0042).
 */
const meta = {
  title: "Writes/Admin actions",
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const CLUB = "00000000-0000-4000-8000-000000000001";

const USER = "00000000-0000-4000-8000-0000000000c1";
const REVOKE_ADMIN = "DELETE /users/{userId}/roles/{role}";
const REMOVE_USER = "DELETE /users/{userId}";

interface AdminView {
  q: string;
  club: string;
  all: string;
  offset: string;
}

const SEARCHED: AdminView = { q: "sam", club: CLUB, all: "", offset: "50" };
const OPENED: AdminView = { q: "", club: "", all: "", offset: "0" };
/** The second page of everyone, after showing everyone. */
const EVERYONE: AdminView = { q: "", club: "", all: "1", offset: "50" };

function AdminLanded(): ReactNode {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <AdminNotice query={queryOf(landed)} /> : null;
}

export const ClubGoneBeforeRecalculation: Story = {
  render: () => (
    <>
      <AdminLanded />
      <ClubsCard clubs={[{ id: CLUB, name: "Riverside" }]} />
    </>
  ),
  beforeEach: () => scriptApi({ "POST /clubs/{clubId}/recalculate-ratings": { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: adminWords.recalculate + adminWords.forClub("Riverside") }));
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent(clubNotices.words.refused.gone.title);
    await expect(alert).toHaveTextContent(clubNotices.words.refused.gone.description);
    await expect(redirect).toHaveBeenCalledWith("/admin?notice=clubs.gone");
    await expect(apiCall).toHaveBeenCalledWith("POST", "/clubs/{clubId}/recalculate-ratings", { params: { path: { clubId: CLUB } } });
  },
};

const AdminUserForm = ({
  action,
  view,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  view: AdminView;
  children: ReactNode;
}): ReactNode => (
  <div className="flex flex-col gap-4">
    <AdminLanded />
    <form action={action}>
      <input type="hidden" name="userId" value={USER} />
      <input type="hidden" name="q" value={view.q} />
      <input type="hidden" name="club" value={view.club} />
      <input type="hidden" name="all" value={view.all} />
      <input type="hidden" name="offset" value={view.offset} />
      {children}
    </form>
  </div>
);

const RevokeAdminForm = ({ view }: { view: AdminView }): ReactNode => (
  <AdminUserForm action={revokeAdmin} view={view}>
    <SubmitButton variant="secondary" fullWidth pendingLabel={adminWords.removing}>
      {adminWords.revoke}
      <span className="sr-only">{adminWords.from("sam@example.test")}</span>
    </SubmitButton>
  </AdminUserForm>
);

const RemoveUserForm = ({ view }: { view: AdminView }): ReactNode => (
  <AdminUserForm action={deleteUser} view={view}>
    <SubmitButton variant="danger" fullWidth pendingLabel={adminWords.removing}>
      {adminWords.remove}
    </SubmitButton>
  </AdminUserForm>
);

const SAYS_USER_KEPT = removalNotices.words.refused["user-kept"].title + removalNotices.words.refused["user-kept"].description;

/**
 * The only Admin, or one by configuration, keeps the role: the web has one set of words for the API's two codes.
 * Admin comes back to the search, Club and page it was on, unrefreshed, and says why.
 */
export const AdminKept: Story = {
  render: () => <RevokeAdminForm view={SEARCHED} />,
  beforeEach: () =>
    scriptApi({
      [REVOKE_ADMIN]: { status: 409, body: { type: "last-admin", title: "The Admin role can't be removed from this User.", status: 409 } },
    }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: adminWords.revoke + adminWords.from("sam@example.test") }));
    const kept = roleNotices.words.refused["admin-kept"];
    await expect((await canvas.findByRole("alert")).textContent).toBe(kept.title + kept.description);
    await expect(redirect).toHaveBeenCalledWith(`/admin?q=sam&club=${CLUB}&offset=50&notice=roles.admin-kept`);
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/users/{userId}/roles/{role}", {
      params: { path: { userId: USER, role: "Admin" } },
    });
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const LastAdmin: Story = {
  render: () => <RemoveUserForm view={SEARCHED} />,
  beforeEach: () =>
    scriptApi({ [REMOVE_USER]: { status: 409, body: { type: "last-admin", title: "This User can't be deleted.", status: 409 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: adminWords.remove }));
    await expect((await canvas.findByRole("alert")).textContent).toBe(SAYS_USER_KEPT);
    await expect(redirect).toHaveBeenCalledWith(`/admin?q=sam&club=${CLUB}&offset=50&notice=removal.last-admin`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

export const UserKept: Story = {
  render: () => <RemoveUserForm view={OPENED} />,
  beforeEach: () => scriptApi({ [REMOVE_USER]: { status: 409, body: { type: "something-new", status: 409 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: adminWords.remove }));
    await expect((await canvas.findByRole("alert")).textContent).toBe(SAYS_USER_KEPT);
    await expect(redirect).toHaveBeenCalledWith("/admin?notice=removal.user-kept");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** From showing everyone: back to everyone, at the same page, not to the shorter list the page opens on. */
export const KeptFromShowAll: Story = {
  render: () => <RemoveUserForm view={EVERYONE} />,
  beforeEach: () =>
    scriptApi({ [REMOVE_USER]: { status: 409, body: { type: "last-admin", title: "This User can't be deleted.", status: 409 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: adminWords.remove }));
    await expect((await canvas.findByRole("alert")).textContent).toBe(SAYS_USER_KEPT);
    await expect(redirect).toHaveBeenCalledWith("/admin?all=1&offset=50&notice=removal.last-admin");
  },
};

/** Another Admin removed them first: a lost race. The whole app refreshes, and the action returns, saying nothing. */
export const RemovedAlready: Story = {
  render: () => <RemoveUserForm view={SEARCHED} />,
  beforeEach: () => scriptApi({ [REMOVE_USER]: { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: adminWords.remove }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/users/{userId}", { params: { path: { userId: USER } } });
    await expect(redirect).not.toHaveBeenCalled();
  },
};

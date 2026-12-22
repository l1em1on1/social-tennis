import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { revalidatePath } from "@storybook/nextjs-vite/cache.mock";
import { getRouter, redirect } from "@storybook/nextjs-vite/navigation.mock";
import type { ReactNode } from "react";
import { expect, mocked, waitFor } from "storybook/test";
import { AdminRefusal } from "@/app/(app)/admin/notices";
import { SubmitButton } from "@/components/ui/submit-button";
import { deleteUser, revokeAdmin } from "@/lib/actions/admin";
import { apiCall, scriptApi } from "@/lib/api/__mocks__/scripted";

/**
 * The Admin actions whose forms sit in the Admin page's sheets, not a component (ADR-0042): a User's Roles and
 * Remove sheets. Each refusal makes the round trip: the API's reply scripted, the button pressed, the redirect, and the
 * words the page reads from it through its own declaration. The page is snapshotted from e2e, so these take no
 * snapshot.
 */
const meta = {
  title: "Writes/Admin actions",
  parameters: { chromatic: { disableSnapshot: true } },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const CLUB = "00000000-0000-4000-8000-000000000001";

/** A page's query, as Next.js hands it to the page it redirected to. */
const queryOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

const USER = "00000000-0000-4000-8000-0000000000c1";
const REVOKE_ADMIN = "DELETE /users/{userId}/roles/{role}";
const REMOVE_USER = "DELETE /users/{userId}";

/** The view and page of the Users list a form is on, as the Admin page's hidden fields keep them. */
interface AdminView {
  q: string;
  club: string;
  all: string;
  offset: string;
}

/** The second page of a search in one Club. */
const SEARCHED: AdminView = { q: "sam", club: CLUB, all: "", offset: "50" };
/** As the page opens: without the members. */
const OPENED: AdminView = { q: "", club: "", all: "", offset: "0" };
/** The second page of everyone, after "Show all". */
const EVERYONE: AdminView = { q: "", club: "", all: "1", offset: "50" };

/** Where an action landed, as the Admin page shows it above its Clubs: the redirect, pushed to the router, read by its own refusal. */
function AdminLanded() {
  const landed = mocked(getRouter().push).mock.lastCall?.[0];
  return typeof landed === "string" ? <AdminRefusal query={queryOf(landed)} /> : null;
}

/** As in a User's sheets on the Admin page: their id, and the view a refusal comes back to. */
const AdminUserForm = ({
  action,
  view,
  children,
}: {
  action: (formData: FormData) => Promise<void>;
  view: AdminView;
  children: ReactNode;
}) => (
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

/** The Roles sheet's Remove admin. */
const RevokeAdminForm = ({ view }: { view: AdminView }) => (
  <AdminUserForm action={revokeAdmin} view={view}>
    <SubmitButton variant="secondary" fullWidth pendingLabel="Removing…">
      Remove admin<span className="sr-only"> from sam@example.test</span>
    </SubmitButton>
  </AdminUserForm>
);

/** The Remove sheet's Remove user. */
const RemoveUserForm = ({ view }: { view: AdminView }) => (
  <AdminUserForm action={deleteUser} view={view}>
    <SubmitButton variant="danger" fullWidth pendingLabel="Removing…">
      Remove user
    </SubmitButton>
  </AdminUserForm>
);

/** The words for a User kept, whichever of the API's refusals. */
const SAYS_USER_KEPT = /^That user wasn't removedThey're you, the only Admin, or an Admin in the app's configuration\.$/;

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
    await userEvent.click(canvas.getByRole("button", { name: "Remove admin from sam@example.test" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      /^The Admin role wasn't removedThat person is the only Admin, or is an Admin in the app's configuration\.$/,
    );
    await expect(redirect).toHaveBeenCalledWith(`/admin?q=sam&club=${CLUB}&offset=50&notice=roles.admin-kept`);
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/users/{userId}/roles/{role}", {
      params: { path: { userId: USER, role: "Admin" } },
    });
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** They became the only Admin meanwhile: the API's type travels, back to the same search, Club and page. */
export const LastAdmin: Story = {
  render: () => <RemoveUserForm view={SEARCHED} />,
  beforeEach: () =>
    scriptApi({ [REMOVE_USER]: { status: 409, body: { type: "last-admin", title: "This User can't be deleted.", status: 409 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove user" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(SAYS_USER_KEPT);
    await expect(redirect).toHaveBeenCalledWith(`/admin?q=sam&club=${CLUB}&offset=50&notice=removal.last-admin`);
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** A 409 of a type the page has no words for, from the first page: the same words, under the web's name. */
export const UserKept: Story = {
  render: () => <RemoveUserForm view={OPENED} />,
  beforeEach: () => scriptApi({ [REMOVE_USER]: { status: 409, body: { type: "something-new", status: 409 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove user" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(SAYS_USER_KEPT);
    await expect(redirect).toHaveBeenCalledWith("/admin?notice=removal.user-kept");
    await expect(revalidatePath).not.toHaveBeenCalled();
  },
};

/** From "Show all": back to everyone, at the same page, not to the shorter list the page opens on. */
export const KeptFromShowAll: Story = {
  render: () => <RemoveUserForm view={EVERYONE} />,
  beforeEach: () =>
    scriptApi({ [REMOVE_USER]: { status: 409, body: { type: "last-admin", title: "This User can't be deleted.", status: 409 } } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove user" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(SAYS_USER_KEPT);
    await expect(redirect).toHaveBeenCalledWith("/admin?all=1&offset=50&notice=removal.last-admin");
  },
};

/** Another Admin removed them first: a lost race. The whole app refreshes, and the action returns, saying nothing. */
export const RemovedAlready: Story = {
  render: () => <RemoveUserForm view={SEARCHED} />,
  beforeEach: () => scriptApi({ [REMOVE_USER]: { status: 404 } }),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Remove user" }));
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/", "layout"));
    await expect(apiCall).toHaveBeenCalledWith("DELETE", "/users/{userId}", { params: { path: { userId: USER } } });
    await expect(redirect).not.toHaveBeenCalled();
  },
};

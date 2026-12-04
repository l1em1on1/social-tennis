import { ButtonLink } from "@/components/ui/button";
import { ButtonStack } from "@/components/ui/button-stack";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { cancelSocialWeek, openSocialWeek, uncancelSocialWeek } from "@/lib/actions";
import type { SocialWeekStatus } from "@/lib/social";

/** What a week's status means for its manager (#15), and what they can do about it. */
const WHAT_NOW: Record<SocialWeekStatus, string> = {
  Upcoming: "It opens for replies when the week before it ends. Open it early to take replies and add to its list now.",
  Open: "It's taking replies until it starts. Sort the list, add to it or take anyone off below.",
  Started: "It's under way, so replies are closed. You can still sort the list, add to it or take anyone off below.",
  Ended: "It's been played.",
  Cancelled: "It's off. Its list stays as it was, and comes back with it.",
};

/**
 * A week's own changes (#15), until it starts: change its settings, open it early, cancel it, or bring it back. Each
 * goes back to the week's page, which says what happened. Cancelling is behind a sheet: members who replied lose
 * their night.
 */
export function SocialWeekActions({
  socialId,
  date,
  status,
  ended,
  drawn = false,
}: {
  socialId: string;
  date: string;
  status: SocialWeekStatus;
  /** The Social has ended: nothing changes. */
  ended: boolean;
  /** It has a draw (#16): under way, its names can still be swapped, as the list can still change (#120). */
  drawn?: boolean;
}) {
  const now =
    status === "Started" && drawn
      ? "It's under way, so replies are closed. You can still swap names in the draw, and change the list below."
      : WHAT_NOW[status];
  const changeable = !ended && (status === "Upcoming" || status === "Open" || status === "Cancelled");
  const week = (
    <>
      <input type="hidden" name="socialId" value={socialId} />
      <input type="hidden" name="date" value={date} />
    </>
  );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-muted">{ended ? "The social has ended, so this week stays as it is." : now}</p>
      {changeable && (
        <ButtonStack>
          {status === "Upcoming" && (
            <form action={openSocialWeek}>
              {week}
              <SubmitButton fullWidth pendingLabel="Opening…">
                Open it early
              </SubmitButton>
            </form>
          )}
          {status === "Cancelled" && (
            <form action={uncancelSocialWeek}>
              {week}
              <SubmitButton fullWidth pendingLabel="Bringing it back…">
                Bring it back
              </SubmitButton>
            </form>
          )}
          <ButtonLink href={`/manage/socials/${socialId}/weeks/${date}/edit`} variant="secondary" fullWidth>
            Change this week
          </ButtonLink>
          {status !== "Cancelled" && (
            <Sheet title="Cancel this week?" trigger="Cancel this week" triggerClassName="w-full">
              <p className="text-fg-muted">
                It&apos;s off for everyone, and its list stays as it was, in case you bring it back. If it&apos;s the week taking replies,
                the next one opens once the last week played has ended.
              </p>
              <form action={cancelSocialWeek}>
                {week}
                <SubmitButton variant="danger" fullWidth pendingLabel="Cancelling…">
                  Cancel the week
                </SubmitButton>
              </form>
            </Sheet>
          )}
        </ButtonStack>
      )}
    </div>
  );
}

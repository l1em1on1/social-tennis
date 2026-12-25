import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { ButtonStack } from "@/components/ui/button-stack";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { cancelSocialWeek, openSocialWeek, uncancelSocialWeek } from "@/lib/actions/socials";
import type { SocialWeekStatus } from "@/lib/social";

/** What a week's status means for its manager, and what they can do about it. */
const WHAT_NOW: Record<SocialWeekStatus, string> = {
  Upcoming: "It opens for replies when the week before it ends. Open it early to take replies and add to its list now.",
  Open: "It's taking replies until it starts. Sort the list, add to it or take anyone off below.",
  Started: "It's under way, so replies are closed. You can still sort the list, add to it or take anyone off below.",
  Ended: "It's been played.",
  Cancelled: "It's off. Its list stays as it was, and comes back with it.",
};

/**
 * What a week's status means for its managers now, in a sentence: an ended Social's weeks stay as they are, and under
 * way with a draw, its names can still be swapped, as the list can still change.
 */
export function weekNow(status: SocialWeekStatus, ended: boolean, drawn: boolean): string {
  if (ended) return "The social has ended, so this week stays as it is.";
  return status === "Started" && drawn
    ? "It's under way, so replies are closed. You can still swap names in the draw, and change the list below."
    : WHAT_NOW[status];
}

/** Whether a week's own settings can change: until it starts, or while it's off, unless the Social has ended. */
export const weekChangeable = (status: SocialWeekStatus, ended: boolean): boolean =>
  !ended && (status === "Upcoming" || status === "Open" || status === "Cancelled");

/**
 * A week's own changes, until it starts: change its settings, open it early, cancel it, or bring it back. Each goes
 * back to the week's page, which says what happened. Cancelling is behind a sheet: members who replied lose their
 * night. Nothing, once it can't change (`weekChangeable`); `weekNow` says why.
 */
export function SocialWeekActions({
  socialId,
  date,
  status,
  ended,
}: {
  socialId: string;
  date: string;
  status: SocialWeekStatus;
  /** The Social has ended: nothing changes. */
  ended: boolean;
}): ReactNode {
  if (!weekChangeable(status, ended)) return null;
  const week = (
    <>
      <input type="hidden" name="socialId" value={socialId} />
      <input type="hidden" name="date" value={date} />
    </>
  );
  return (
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
            It&apos;s off for everyone, and its list stays as it was, in case you bring it back. If it&apos;s the week taking replies, the
            next one opens once the last week played has ended.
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
  );
}

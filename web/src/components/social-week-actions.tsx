import { socialRunningWords as words } from "@/words/social-running";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { ButtonStack } from "@/components/ui/button-stack";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { cancelSocialWeek, openSocialWeek, uncancelSocialWeek } from "@/lib/actions/social-weeks";
import type { SocialWeekStatus } from "@/lib/social";

export const weekChangeable = (status: SocialWeekStatus, ended: boolean): boolean =>
  !ended && (status === "Upcoming" || status === "Open" || status === "Cancelled");

/** Cancelling is behind a sheet: members who replied lose their night. */
export function SocialWeekActions({
  socialId,
  date,
  status,
  ended,
}: {
  socialId: string;
  date: string;
  status: SocialWeekStatus;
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
          <SubmitButton fullWidth pendingLabel={words.opening}>
            {words.open}
          </SubmitButton>
        </form>
      )}
      {status === "Cancelled" && (
        <form action={uncancelSocialWeek}>
          {week}
          <SubmitButton fullWidth pendingLabel={words.restoring}>
            {words.restore}
          </SubmitButton>
        </form>
      )}
      <ButtonLink href={`/manage/socials/${socialId}/weeks/${date}/edit`} variant="secondary" fullWidth>
        {words.edit}
      </ButtonLink>
      {status !== "Cancelled" && (
        <Sheet title={words.cancelTitle} trigger={words.cancel} triggerClassName="w-full">
          <p className="text-fg-muted">{words.cancelHint}</p>
          <form action={cancelSocialWeek}>
            {week}
            <SubmitButton variant="danger" fullWidth pendingLabel={words.cancelling}>
              {words.cancelConfirm}
            </SubmitButton>
          </form>
        </Sheet>
      )}
    </ButtonStack>
  );
}

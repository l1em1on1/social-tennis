import type { ReactNode } from "react";
import { CourtList } from "@/components/court-list";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { ButtonRow } from "@/components/ui/button-stack";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { SubmitButton } from "@/components/ui/submit-button";
import { endSocial } from "@/lib/actions/socials";
import { formatDate } from "@/lib/dates";
import {
  type SocialCourt,
  describeFormat,
  describeSingles,
  describeWhen,
  describeWhoFor,
  type RiverStart,
  type SocialFormat,
  type SocialGender,
  type SocialSingles,
} from "@/lib/social";
import type { Weekday } from "@/lib/times";

/**
 * A Social's settings on its page, with "Change the settings" and "End the social" while it runs. Ending is behind a
 * sheet: it can't be undone, and the weeks to come go with their lists. Members see how it runs, and nothing to
 * change (`forMembers`).
 */
export function SocialSettingsCard({
  social,
  forMembers = false,
}: {
  /** The members' page: how it runs, with nothing of its managers'. */
  forMembers?: boolean;
  social: {
    id: string;
    name: string;
    weekday: Weekday;
    startTime: string;
    endTime: string;
    roundMinutes: number;
    /** Its usual courts, the top court first. */
    courts: readonly SocialCourt[];
    format: SocialFormat;
    riverStart: RiverStart | null;
    singles: SocialSingles;
    minLevel: number | null;
    maxLevel: number | null;
    gender: SocialGender | null;
    invitationOnly: boolean;
    keepScores: boolean;
    firstDate: string;
    endedAt: string | null;
  };
}): ReactNode {
  const ended = social.endedAt !== null;
  return (
    <Card title={forMembers ? "How it runs" : "Settings"} aside={ended ? <Badge>Ended</Badge> : undefined}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">When</dt>
        <dd>{describeWhen(social.weekday, social.startTime, social.endTime)}</dd>
        <dt className="text-fg-muted">Rounds</dt>
        <dd>{social.roundMinutes} minutes each</dd>
        <dt className="text-fg-muted">Courts</dt>
        <dd>
          <CourtList courts={social.courts} />
        </dd>
        <dt className="text-fg-muted">Draw</dt>
        <dd>{describeFormat(social.format, social.riverStart)}</dd>
        <dt className="text-fg-muted">Singles</dt>
        <dd>{describeSingles(social.singles)}</dd>
        <dt className="text-fg-muted">For</dt>
        <dd>{describeWhoFor(social, forMembers ? "member" : "manager")}</dd>
        <dt className="text-fg-muted">Scores</dt>
        <dd>{social.keepScores ? "Kept" : "Not kept"}</dd>
        <dt className="text-fg-muted">First week</dt>
        <dd>{formatDate(social.firstDate)}</dd>
      </dl>
      {forMembers ? (
        ended && <p className="mt-4 text-sm text-fg-muted">It&apos;s ended. Its past weeks are still here, with their lists.</p>
      ) : ended ? (
        <p className="mt-4 text-sm text-fg-muted">It&apos;s ended, so nothing about it changes now.</p>
      ) : (
        <div className="mt-4">
          <ButtonRow>
            <ButtonLink href={`/manage/socials/${social.id}/edit`} variant="secondary">
              Change the settings
            </ButtonLink>
            <Sheet title={`End ${social.name}?`} trigger="End the social">
              <p className="text-fg-muted">
                The weeks already played stay. Every week still to come goes, with its list, the open one too. There&apos;s no undoing it.
              </p>
              <form action={endSocial}>
                <input type="hidden" name="socialId" value={social.id} />
                <SubmitButton variant="danger" fullWidth pendingLabel="Ending…">
                  End {social.name}
                </SubmitButton>
              </form>
            </Sheet>
          </ButtonRow>
        </div>
      )}
    </Card>
  );
}

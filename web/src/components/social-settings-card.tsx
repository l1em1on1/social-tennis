import { socialWords as words, socialSettingsWords as labels } from "@/words/socials";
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
 * Ending is behind a sheet: it can't be undone, and the weeks to come go with
 * their lists.
 */
export function SocialSettingsCard({
  social,
  forMembers = false,
}: {
  /** With nothing of its managers'. */
  forMembers?: boolean;
  social: {
    id: string;
    name: string;
    weekday: Weekday;
    startTime: string;
    endTime: string;
    roundMinutes: number;
    /** The top court first. */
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
    <Card title={forMembers ? labels.how : labels.settings} aside={ended ? <Badge>{words.ended}</Badge> : undefined}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-fg-muted">{labels.when}</dt>
        <dd>{describeWhen(social.weekday, social.startTime, social.endTime)}</dd>
        <dt className="text-fg-muted">{labels.rounds}</dt>
        <dd>{labels.minutes(social.roundMinutes)}</dd>
        <dt className="text-fg-muted">{labels.courts}</dt>
        <dd>
          <CourtList courts={social.courts} />
        </dd>
        <dt className="text-fg-muted">{labels.draw}</dt>
        <dd>{describeFormat(social.format, social.riverStart)}</dd>
        <dt className="text-fg-muted">{labels.singles}</dt>
        <dd>{describeSingles(social.singles)}</dd>
        <dt className="text-fg-muted">{labels.for}</dt>
        <dd>{describeWhoFor(social, forMembers ? "member" : "manager")}</dd>
        <dt className="text-fg-muted">{labels.scores}</dt>
        <dd>{social.keepScores ? labels.kept : labels.notKept}</dd>
        <dt className="text-fg-muted">{labels.first}</dt>
        <dd>{formatDate(social.firstDate)}</dd>
      </dl>
      {forMembers ? (
        ended && <p className="mt-4 text-sm text-fg-muted">{labels.endedMember}</p>
      ) : ended ? (
        <p className="mt-4 text-sm text-fg-muted">{labels.endedManager}</p>
      ) : (
        <div className="mt-4">
          <ButtonRow>
            <ButtonLink href={`/manage/socials/${social.id}/edit`} variant="secondary">
              {labels.edit}
            </ButtonLink>
            <Sheet title={labels.confirm(social.name)} trigger={labels.end}>
              <p className="text-fg-muted">{labels.warning}</p>
              <form action={endSocial}>
                <input type="hidden" name="socialId" value={social.id} />
                <SubmitButton variant="danger" fullWidth pendingLabel={labels.ending}>
                  {labels.endNamed(social.name)}
                </SubmitButton>
              </form>
            </Sheet>
          </ButtonRow>
        </div>
      )}
    </Card>
  );
}

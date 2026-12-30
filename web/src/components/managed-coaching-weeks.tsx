import type { ReactNode } from "react";
import { OtherReplies } from "@/components/other-replies";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { HiddenFields } from "@/components/ui/hidden-fields";
import { SubmitButton } from "@/components/ui/submit-button";
import { bringBackCoachingWeek, callOffCoachingWeek } from "@/lib/actions/coaching";
import { placesLeft, type ManagedSession, type ManagedWeek, type WeekOtherReplies } from "@/lib/coaching";
import { formatShortDay } from "@/lib/dates";
import { coachingWords, manageCoachingWords } from "@/words/coaching";

const { session: words } = manageCoachingWords;

const namesOf = (players: ManagedWeek["players"]): string => players.map((player) => player.name).join(", ");

function Week({
  clubId,
  session,
  week,
  others,
}: {
  clubId: string;
  session: ManagedSession;
  week: ManagedWeek;
  others?: WeekOtherReplies;
}): ReactNode {
  const { length: coming } = week.players;
  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{formatShortDay(week.date)}</span>
        {week.cancelled ? (
          <Badge tone="warning">{coachingWords.off}</Badge>
        ) : (
          session.takesReplies && (
            <span className="text-sm text-fg-muted">{coachingWords.howMany(coming, placesLeft(session.places, coming))}</span>
          )
        )}
        {week.started && !week.cancelled && <Badge>{coachingWords.started}</Badge>}
      </div>
      {session.takesReplies && <p className="text-sm break-words">{coming === 0 ? words.nobody : namesOf(week.players)}</p>}
      {session.takesReplies && week.maybes.length > 0 && (
        <p className="text-sm break-words text-fg-muted">{words.maybes(namesOf(week.maybes))}</p>
      )}
      {others && <OtherReplies outs={others.outs} noReply={others.noReply} onDay={words.onDay(week.date)} />}
      {!week.started && (
        <form action={week.cancelled ? bringBackCoachingWeek : callOffCoachingWeek}>
          <HiddenFields fields={{ clubId, sessionId: session.id, date: week.date }} />
          <SubmitButton variant="secondary" pendingLabel={coachingWords.pending}>
            {week.cancelled ? words.bringBack : words.callOff}
            <span className="sr-only">{words.onDay(week.date)}</span>
          </SubmitButton>
        </form>
      )}
    </li>
  );
}

export function ManagedCoachingWeeks({
  clubId,
  session,
  others,
}: {
  clubId: string;
  session: ManagedSession;
  /** None for a session that takes no replies. */
  others: WeekOtherReplies[];
}): ReactNode {
  return (
    <Card title={session.takesReplies ? words.weeksTitle : words.noReplies.weeksTitle}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-fg-muted">{session.takesReplies ? words.callOffHint : words.noReplies.hint}</p>
        <ul className="divide-y divide-border">
          {session.weeks.map((week) => (
            <Week key={week.date} clubId={clubId} session={session} week={week} others={others.find(({ date }) => date === week.date)} />
          ))}
        </ul>
      </div>
    </Card>
  );
}

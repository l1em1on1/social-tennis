import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Pager, pageRange } from "@/components/ui/pager";
import type { components } from "@/lib/api/schema";
import { WEEK_STATUS, courtCount, formatWeekShort } from "@/lib/social";
import { hhmm } from "@/lib/times";

type Week = components["schemas"]["SocialSessionSummary"];

/**
 * A Social's weeks on its page (#15): to come, or past, a page at a time (ADR-0012). Each opens the week's own page,
 * where its manager opens it early, cancels it or brings it back, changes it, and sees its list. A row says the
 * week's times and courts, whether it changed anything for itself, and its status.
 */
export function SocialWeeks({
  socialId,
  title,
  weeks,
  total,
  offset,
  empty,
  previousHref,
  nextHref,
}: {
  socialId: string;
  /** "Weeks to come" or "Past weeks": the card's title and the list's name. */
  title: string;
  weeks: Week[];
  total: number;
  offset: number;
  empty: string;
  previousHref?: string;
  nextHref?: string;
}) {
  return (
    <Card title={`${title} (${total})`}>
      {weeks.length === 0 ? (
        <p className="text-sm text-fg-muted">{empty}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <ul aria-label={title} className="divide-y divide-border">
            {weeks.map((week) => (
              <li key={week.date}>
                <Link
                  href={`/manage/socials/${socialId}/weeks/${week.date}`}
                  className="flex min-h-12 items-center justify-between gap-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-accent underline">{formatWeekShort(week.date)}</span>
                    <span className="block text-sm text-fg-muted">
                      {hhmm(week.startTime)}–{hhmm(week.endTime)} · {courtCount(week.courts)}
                      {week.changed && " · changed"}
                      {week.note && " · a note"}
                    </span>
                  </span>
                  <Badge tone={WEEK_STATUS[week.status].tone}>{WEEK_STATUS[week.status].label}</Badge>
                </Link>
              </li>
            ))}
          </ul>
          {(previousHref || nextHref) && <p className="text-sm text-fg-muted">{pageRange(offset, weeks.length, total)}</p>}
          <Pager label={title.toLowerCase()} previousHref={previousHref} nextHref={nextHref} />
        </div>
      )}
    </Card>
  );
}

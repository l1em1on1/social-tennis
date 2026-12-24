import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LinkRow } from "@/components/ui/link-row";
import { Pager, pageRange } from "@/components/ui/pager";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { formatShortDayWithYear } from "@/lib/dates";
import { WEEK_STATUS, courtCount } from "@/lib/social";
import { hhmm } from "@/lib/times";

type Week = components["schemas"]["SocialSessionSummary"];

/**
 * A Social's weeks on its page: those to come, which fit one page, or past ones, a page at a time (ADR-0010). Each
 * opens the week's own page: its managers', where they open it early, cancel it or bring it back, change it, and sort
 * its list; or the members', where they reply and see the list. A row says the week's times and courts, whether it
 * changed anything for itself, and its status.
 */
export function SocialWeeks({
  basePath,
  title,
  weeks,
  total,
  offset = 0,
  empty,
  previousHref,
  nextHref,
}: {
  /** The Social's page its weeks' pages are under: `/manage/socials/{id}` for its managers, `/socials/{id}` for members. */
  basePath: string;
  /** "Weeks to come", "Coming up" or "Past weeks": the card's title and the list's name. */
  title: string;
  weeks: Week[];
  /** How many there are, said in the title: none for the few a member sees coming up, which aren't all of them. */
  total?: number;
  /** Where this page of them starts, when they're paged. */
  offset?: number;
  empty: string;
  previousHref?: string;
  nextHref?: string;
}): ReactNode {
  return (
    <Card title={total === undefined ? title : `${title} (${total})`}>
      {weeks.length === 0 ? (
        <p className="text-sm text-fg-muted">{empty}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <ul aria-label={title} className="divide-y divide-border">
            {weeks.map((week) => (
              <LinkRow
                key={week.date}
                href={`${basePath}/weeks/${week.date}`}
                title={formatShortDayWithYear(week.date)}
                aside={<Badge tone={WEEK_STATUS[week.status].tone}>{WEEK_STATUS[week.status].label}</Badge>}
              >
                <p>
                  <Phrases>{`${hhmm(week.startTime)}–${hhmm(week.endTime)} · ${courtCount(week.courts.length)}`}</Phrases>
                </p>
                {(week.changed || week.note) && <p>{week.changed ? (week.note ? "Changed, with a note" : "Changed") : "With a note"}</p>}
              </LinkRow>
            ))}
          </ul>
          {(previousHref || nextHref) && <p className="text-sm text-fg-muted">{pageRange(offset, weeks.length, total ?? weeks.length)}</p>}
          <Pager label={title.toLowerCase()} previousHref={previousHref} nextHref={nextHref} />
        </div>
      )}
    </Card>
  );
}

import { courtCount } from "@/words/social-courts";
import { socialWords as words } from "@/words/socials";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LinkRow } from "@/components/ui/link-row";
import { Pager, pageRange } from "@/components/ui/pager";
import { Phrases } from "@/components/ui/phrases";
import type { components } from "@/lib/api/schema";
import { formatShortDayWithYear } from "@/lib/dates";
import { WEEK_STATUS } from "@/lib/social";
import { hhmm } from "@/lib/times";

type Week = components["schemas"]["SocialSessionSummary"];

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
  title: string;
  weeks: Week[];
  /** None for the few a member sees coming up, which aren't all of them. */
  total?: number;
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
                {(week.changed || week.note) && <p>{week.changed ? (week.note ? words.changedWithNote : words.changed) : words.note}</p>}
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

"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { SocialCall } from "@/components/social-call";
import { SocialWeekActions, weekChangeable, weekNow } from "@/components/social-week-actions";
import { WeekDetails, WeekNote } from "@/components/social-week-card";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { Note } from "@/components/ui/note";
import type { components } from "@/lib/api/schema";
import {
  WEEK_STATUS,
  courtCount,
  courtName,
  describeClosure,
  describeCourts,
  describeFormat,
  drawPlaces,
  roundsIn,
  waitingForDraw,
} from "@/lib/social";

type Week = components["schemas"]["GetSocialSessionResponse"];
type Pill = { key: string; label: string; tone: BadgeTone; dashed?: boolean };

/**
 * The summary's pills: where the week stands, its courts and rounds, how many are in the draw (or playing, before
 * one), its empty places, dashed in amber, and how many wait. A week that's off has nobody playing, only a list.
 */
function pillsOf(week: Week): Pill[] {
  const { list, draw, status } = week;
  const rounds = roundsIn(week.startTime, week.endTime, week.roundMinutes);
  const pills: Pill[] = [
    { key: "status", label: WEEK_STATUS[status].label, tone: WEEK_STATUS[status].tone },
    {
      key: "courts",
      label: `${courtCount(week.courts.length)} · ${rounds} ${rounds === 1 ? "round" : "rounds"}`,
      tone: "court",
    },
  ];
  if (status === "Cancelled") {
    return [...pills, { key: "listed", label: `${list.playing.length + list.waiting.length} on the list`, tone: "neutral" }];
  }
  if (draw) {
    const { places, empty } = drawPlaces(draw);
    pills.push({ key: "drawn", label: `${places - empty} in the draw`, tone: "neutral" });
    if (empty > 0) pills.push({ key: "empty", label: `${empty} empty`, tone: "warning", dashed: true });
    pills.push({ key: "waiting", label: `${waitingForDraw(list, draw).length} waiting`, tone: "neutral" });
  } else {
    pills.push({ key: "playing", label: `${list.playing.length} ${status === "Ended" ? "played" : "playing"}`, tone: "neutral" });
    pills.push({ key: "waiting", label: `${list.waiting.length} waiting`, tone: "neutral" });
  }
  return pills;
}

/**
 * A week as its managers run it, on one line: its status, courts and draw, with "Change ⋯", which opens the week's
 * settings and today's actions under it (change this week, open it early, cancel it or bring it back:
 * `SocialWeekActions`), as a disclosure, so focus stays on the page. Under the line, what its status means now
 * (`weekNow`), the week's note and, while it's short, calling for players (`SocialCall`); then the summary's pills. A week that can't change any more says "Details ⋯".
 */
export function SocialWeekSummary({
  socialId,
  week,
  ended,
}: {
  socialId: string;
  week: Week;
  /** The Social has ended: nothing about its weeks changes. */
  ended: boolean;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const heading = `week-${week.date}`;
  const panel = `week-change-${week.date}`;
  const changeable = weekChangeable(week.status, ended);
  // A heads-up only: the week plays on its closed courts unless its managers pick others, until it starts.
  const closed = changeable ? week.courts.flatMap((court) => (court.closure ? [{ court, closure: court.closure }] : [])) : [];

  return (
    <section aria-labelledby={heading} className="flex flex-col gap-3">
      <Card>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 id={heading} className="text-xs font-semibold tracking-wide text-fg-muted uppercase">
                This week
              </h2>
              <p className="font-semibold break-words">
                {WEEK_STATUS[week.status].label} · {describeCourts(week.courts)} · {describeFormat(week.format, week.riverStart)}
              </p>
            </div>
            <Button variant="secondary" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)} className="shrink-0 px-3">
              {changeable ? "Change" : "Details"}
              <Icon name="more" />
            </Button>
          </div>
          <p className="text-sm text-fg-muted">{weekNow(week.status, ended, week.draw !== null)}</p>
          {closed.length > 0 && (
            <Note tone="warning" compact>
              {closed.map(({ court, closure }) => (
                <p key={court.id}>
                  <strong>
                    Heads-up: {courtName(court.number)} is closed {describeClosure(closure)}.
                  </strong>
                </p>
              ))}
              <p>
                This week still plays on {closed.length === 1 ? "it, unless you pick another" : "them, unless you pick others"}.{" "}
                <Link href={`/manage/socials/${socialId}/weeks/${week.date}/edit`} className="font-semibold underline">
                  {closed.length === 1 ? "Pick another court" : "Pick other courts"}
                </Link>
              </p>
            </Note>
          )}
          <div id={panel} hidden={!open} className="border-t border-border pt-4">
            <div className="flex flex-col gap-4">
              <WeekDetails week={week} />
              <SocialWeekActions socialId={socialId} date={week.date} status={week.status} ended={ended} />
            </div>
          </div>
          {week.note && <WeekNote note={week.note} />}
          <SocialCall socialId={socialId} week={week} ended={ended} />
        </div>
      </Card>
      <ul aria-label="This week at a glance" className="flex flex-wrap gap-1.5">
        {pillsOf(week).map((pill) => (
          <li key={pill.key}>
            <Badge tone={pill.tone} dashed={pill.dashed}>
              {pill.label}
            </Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}

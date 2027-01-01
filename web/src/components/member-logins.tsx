import type { ReactNode } from "react";
import Link from "next/link";
import { LevelButton, LevelSheet } from "@/components/level-sheet";
import { MemberSheets, RemoveButton, RoleButton } from "@/components/member-sheets";
import { Badge } from "@/components/ui/badge";
import type { components } from "@/lib/api/schema";
import { guestResultsHref } from "@/lib/club";
import { ROLE_NAMES } from "@/words/club-roles";
import { clubRatingsWords } from "@/words/club-ratings";
import { guestWords } from "@/words/guest-results";
import { memberWords } from "@/words/members";

type Schemas = components["schemas"];
type Member = Schemas["ClubMember"];

/** In the order the logins first appear. */
function groupByEmail(members: Member[]): [string, Member[]][] {
  const groups = new Map<string, Member[]>();
  for (const member of members) {
    groups.set(member.email, [...(groups.get(member.email) ?? []), member]);
  }
  return [...groups];
}

/**
 * A row for each Player on a wide screen: their name, the login, then what can
 * be done. The Role button stays with its login, so Tab goes along the row.
 */
export function MemberLogins({
  club,
  view,
  members,
}: {
  club: Pick<Schemas["ClubSummary"], "id" | "name">;
  /** The search to come back to. */
  view: string;
  members: Member[];
}): ReactNode {
  return (
    // One sheet of each kind for them all, which each member's buttons open.
    <LevelSheet view={view}>
      <MemberSheets club={{ id: club.id, name: club.name }}>
        <ul className="divide-y divide-border">
          {groupByEmail(members).map(([email, held]) => (
            <Login key={email} clubId={club.id} email={email} held={held} />
          ))}
        </ul>
      </MemberSheets>
    </LevelSheet>
  );
}

function Login({ clubId, email, held }: { clubId: string; email: string; held: Member[] }): ReactNode {
  const [{ userId, signedIn, roles }] = held;
  return (
    <li className="flex flex-col py-2 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto_auto] lg:gap-x-3 lg:py-1">
      {/* Over the Players' rows, which span every column, so its button takes the click. */}
      <div className="flex items-center gap-2 lg:z-1 lg:col-start-2 lg:row-start-1 lg:min-h-11 lg:self-start">
        <div className="flex min-w-0 flex-1 items-center gap-2 lg:flex-col lg:items-start lg:gap-1">
          <p className="min-w-0 flex-1 text-sm text-fg-muted max-lg:truncate lg:max-w-full lg:flex-none lg:wrap-anywhere">{email}</p>
          {/* Up to three badges don't fit in a row beside an email on a phone: they stack, at the right. */}
          {(!signedIn || roles.length > 0) && (
            <div className="flex min-w-0 flex-wrap justify-end gap-1 lg:justify-start">
              {!signedIn && <Badge>{memberWords.notSignedIn}</Badge>}
              {roles.map((role) => (
                <Badge key={role} tone={role === "Manager" ? "accent" : undefined}>
                  {ROLE_NAMES[role]}
                </Badge>
              ))}
            </div>
          )}
        </div>
        <RoleButton login={{ email, userId, roles, names: held.map((member) => member.name) }} />
      </div>
      <ul aria-label={memberWords.playersOf(email)} className="flex flex-col lg:col-span-full lg:row-start-1 lg:grid lg:grid-cols-subgrid">
        {held.map((member) => (
          <li key={member.playerId} className="flex items-center gap-2 lg:col-span-full lg:grid lg:grid-cols-subgrid lg:gap-x-3">
            <div className="min-w-0 flex-1 lg:contents">
              <p className="break-words">
                <span className="font-medium">{member.name}</span>
                <span className="text-sm text-fg-muted">
                  {" · "}
                  {[member.level === null ? null : clubRatingsWords.level(member.level), member.gender].filter(Boolean).join(" · ") ||
                    memberWords.unset}
                </span>
              </p>
              <Link
                prefetch={false}
                className="flex min-h-11 w-fit items-center text-sm text-accent underline lg:col-start-3"
                href={guestResultsHref(clubId, member.playerId)}
                aria-label={guestWords.open(member.name)}
              >
                {guestWords.title}
              </Link>
            </div>
            <LevelButton member={{ ...member, clubId }} />
            <RemoveButton member={member} />
          </li>
        ))}
      </ul>
    </li>
  );
}

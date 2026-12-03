import Link from "next/link";
import { SocialCard } from "@/components/social-card";
import { EmptyState } from "@/components/ui/states";
import type { components } from "@/lib/api/schema";
import { describeWhen } from "@/lib/social";

type Schemas = components["schemas"];

/**
 * One Club's Socials on the members' Socials tab (#15): each running one as a card, with its next week; then those
 * ended, by name, each opening its page and its past weeks. A Club with none says so.
 */
export function SocialsAtClub({
  club,
  socials,
}: {
  club: { id: string; name: string };
  socials: { social: Schemas["ClubSocial"]; week: Schemas["GetSocialSessionResponse"] | null }[];
}) {
  const running = socials.filter(({ social }) => social.endedAt === null);
  const ended = socials.filter(({ social }) => social.endedAt !== null);
  const headingId = `club-${club.id}`;
  return (
    // From md, the cards sit two by two (#225).
    <section aria-labelledby={headingId} className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start">
      <h2 id={headingId} className="text-base font-semibold break-words md:col-span-2">
        {club.name}
      </h2>
      {running.length === 0 ? (
        <div className="md:col-span-2">
          {/* With ended ones below, "yet" would read as wrong (#332 review). */}
          {ended.length > 0 ? (
            <EmptyState title="No socials running" description={`When a new one starts at ${club.name}, it shows up here.`} />
          ) : (
            <EmptyState title="No socials yet" description={`When a social starts at ${club.name}, it shows up here.`} />
          )}
        </div>
      ) : (
        running.map(({ social, week }) => <SocialCard key={social.id} social={social} week={week} />)
      )}
      {ended.length > 0 && (
        <div className="flex flex-col gap-1 md:col-span-2">
          <h3 className="text-sm font-semibold">Ended</h3>
          <ul aria-label={`Ended socials at ${club.name}`} className="flex flex-col text-sm">
            {ended.map(({ social }) => (
              <li key={social.id} className="flex flex-wrap items-center gap-x-2">
                <Link
                  href={`/socials/${social.id}`}
                  className="inline-flex min-h-11 items-center font-medium break-words text-accent underline"
                >
                  {social.name}
                </Link>
                <span className="text-fg-muted">{describeWhen(social.weekday, social.startTime, social.endTime)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

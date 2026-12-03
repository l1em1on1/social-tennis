import type { Metadata } from "next";
import { SocialsAtClub } from "@/components/socials-at-club";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { apiWithSession } from "@/lib/api/server";
import { readMemberSocials } from "@/lib/member-socials";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Socials" };

const heading = <h1 className="text-4xl leading-none font-black">Socials</h1>;

/**
 * The Socials tab (#15): every Social at the Clubs the member's Players are in, each with its next week, and each of
 * their Players' replies and places there. A week's page takes the replies. Unlike Leagues, it's all the member's
 * Players at once, as each week answers for them all (`yourPlayers`).
 */
export default async function SocialsPage() {
  const [viewer, api] = await Promise.all([getViewer(), apiWithSession()]);

  if (viewer.players.length === 0) {
    return (
      <>
        {heading}
        <EmptyState title="Tell us your name first" description="Save it on Home, then join a club and its socials." />
      </>
    );
  }

  // Each Club once, though two of the member's Players are in it.
  const clubs = [
    ...new Map(viewer.players.flatMap((player) => player.clubs.filter((club) => club.approved)).map((club) => [club.id, club])).values(),
  ].map(({ id, name }) => ({ id, name }));
  if (clubs.length === 0) {
    return (
      <>
        {heading}
        <EmptyState
          title="Join a club first"
          description="Socials belong to a club. Ask your club's manager for its join link, or to add you."
        />
      </>
    );
  }

  const read = await readMemberSocials(api, clubs);
  if (!read) {
    return (
      <>
        {heading}
        <ErrorState title="Your socials didn't load" description="The server didn't answer just now. Try again in a moment." />
      </>
    );
  }

  return (
    <>
      {heading}
      {read.map(({ club, socials }) => (
        <SocialsAtClub key={club.id} club={club} socials={socials} />
      ))}
    </>
  );
}

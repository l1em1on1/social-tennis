import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { privacyContact } from "@/lib/privacy";
import { PageTitle } from "@/components/shell/page-title";
import { BackLink } from "@/components/ui/back-link";

export const metadata: Metadata = { title: "Privacy" };

function Section({ title, children }: { title: string; children: ReactNode }): ReactNode {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** Public, so it opens without signing in (ADR-0024). */
export default async function PrivacyPage(): Promise<ReactNode> {
  // Configuration is read per request (Next.js docs, "Runtime environment variables").
  await connection();
  const { controller, email } = privacyContact();
  const contact = email ? (
    <a href={`mailto:${email}`} className="font-medium text-accent underline">
      {email}
    </a>
  ) : (
    "the club's Admin"
  );

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-8 leading-relaxed">
      <BackLink href="/">Back to the app</BackLink>
      <PageTitle>Privacy notice</PageTitle>

      <Section title="Who we are">
        <p>
          {controller} runs this app for its tennis leagues and socials, and is responsible for the data in it. Questions and requests go to{" "}
          {contact}.
        </p>
      </Section>

      <Section title="What we hold">
        <ul className="list-disc pl-5">
          <li>
            Your email address, which is how you sign in, when you last signed in, which clubs and leagues you manage, whether you&apos;re
            an Admin, and whether you&apos;ve turned off the updates we send you.
          </li>
          <li>
            For each of your players: name and gender, and in each club a level, which your club&apos;s managers set, and a doubles and a
            singles rating worked out from results; and in each social that keeps scores, a rating from its doubles games: see Ratings,
            below.
          </li>
          <li>
            Which clubs and leagues each player is in or has asked to join or leave, the answers, and their games and scores: the days they
            pick as free to play with their times, their usual week, and the date, start time and court note agreed for a game. In a league
            that asks the other side to confirm each score: who confirmed it, or the score they have instead and any note they add.
          </li>
          <li>
            The games your players challenge others to, or are challenged to: who&apos;s on which side, who said yes, when and where, how
            it&apos;s scored, whether it counts towards ratings, is friendly or is private, who said no or cancelled it, its score and who
            entered it.
          </li>
          <li>
            Each player&apos;s replies to a social&apos;s weeks (in, maybe or out, and whether they&apos;re happy to play singles), each
            week&apos;s list, in order, and its draw: who plays with and against whom. Where a social keeps scores, each game&apos;s score,
            and who played it.
          </li>
          <li>
            Which players a social&apos;s managers invite to it, and when, so that a social can be for those invited alone. We tell each
            player invited in the app.
          </li>
          <li>
            Which socials and coaching sessions each of your players follows, or has unfollowed, until they leave the club. Saying in or
            maybe follows one, and so does an invitation to a social. We use it to tell you when a social&apos;s new week opens, and to show
            whoever runs it who hasn&apos;t replied.
          </li>
          <li>
            The updates we send you in the app, such as a game&apos;s date, a challenge or an invitation to a social, and when you read
            them. They can name the other players in the game or, for a club&apos;s managers and for Admins, whoever&apos;s asking to join a
            club. For a league&apos;s managers and its club&apos;s, they can name whoever&apos;s asking to join the league, any partner they
            named, and whoever&apos;s asking to withdraw. When a club or a league answers, whoever asked gets an update naming that player
            and saying whether they&apos;re in. In doubles, a partner let in with them gets it too, and both partners get the answer when
            either asks to withdraw. These name both, and who asked. Only you see yours. We also keep which kinds you&apos;ve turned off.
          </li>
          <li>
            If you turn on notifications for a phone or browser: its address at its maker&apos;s notification service, and the keys that
            encrypt what we send it.
          </li>
          <li>
            What each of your players replied to each week of the club&apos;s coaching: in, maybe or out. And for each coach the club lists:
            their name, the contact email they give and a few words about them, whether or not they use the app.
          </li>
          <li>The name of a guest a social&apos;s manager adds to a week, for someone without an account, and the level they give them.</li>
          <li>An email address a Manager pre-approves for a club, before that person has signed in.</li>
          <li>
            A club&apos;s results from before it used the app, if it loads them: each game&apos;s date, the names of who played it, as the
            club typed them, and its score. They may name people who never join the app. We keep them only to work out ratings, until an
            Admin removes them.
          </li>
          <li>
            A player from a club&apos;s earlier results, by name and level and without an email address, for its ratings, until a manager
            gives it to the person or the results are removed. The club&apos;s managers and Admins can see it.
          </li>
          <li>Each sign-in link, with the address it went to, until the nightly clean-up after it&apos;s used or expires.</li>
        </ul>
        <p>A Manager may add a member by name and email before they have signed in. Every email we send links to this notice.</p>
      </Section>

      <Section title="Why">
        <p>
          To run the leagues, socials and coaching you take part in. That is our legitimate interest, so we don&apos;t ask for consent. We
          email you a link to sign in. You can turn off the updates we send you in Profiles.
        </p>
      </Section>

      <Section title="Ratings">
        <p>
          Each club works out two ratings for each of its members from their results: one for doubles and one for singles. Once the club
          switches them on, the doubles one balances a social&apos;s draw, and the matching one suggests the order a league starts in. Until
          then, those go by each member&apos;s level.
        </p>
        <p>
          Both start at the level your club&apos;s managers give you. Then your results move them: scored league games, games at socials
          that keep scores, challenges made to count once the score is settled, and past results the club gives us. Each counts doubles or
          singles in full, and the other for half. A win moves a rating up and a loss moves it down. How big the win was doesn&apos;t
          matter. A surprise moves it further, like beating stronger players, and it moves more while you&apos;ve few results or
          haven&apos;t played for a while. A social&apos;s games count for half, unless its managers pick full or none. We work them out
          afresh every night. Club managers and Admins can see the number of results used and the date of the latest one, for each. Social
          managers can see the number too, for players on their lists.
        </p>
        <p>
          Club managers and Admins can see all club ratings. League managers can see ratings for players in their league or asking to join.
          Social managers can see ratings for players on their lists. Membership alone doesn&apos;t let you see club ratings, even your own.
          You can ask us for yours.
        </p>
        <p>
          A social that keeps scores also has a rating of its own for each of its players, worked out the same way from that social&apos;s
          doubles games alone, past results added to it included, and how many games it&apos;s from. Its managers can have it balance that
          social&apos;s draw instead. Those who run the social see it, and members don&apos;t, unless its managers choose to show it. Then
          everyone who can see the social&apos;s lists sees it by the player&apos;s name. It starts from the player&apos;s level, so others
          can roughly tell that level from it, a child&apos;s player included. It goes when the player leaves the club.
        </p>
      </Section>

      <Section title="Children">
        <p>A child&apos;s player is held by their parent&apos;s login, with no email or login of its own. Children don&apos;t sign in.</p>
      </Section>

      <Section title="Cookies">
        <p>
          Two are needed for the app to work: one keeps you signed in, the other remembers which of your players you&apos;re playing as.
          While you sign in, another links the emailed code to your device, for a few minutes. If you manage more than one club, one more
          remembers which you opened last, for 30 days or until you sign out. If you turn on notifications here, your browser also keeps a
          note that they&apos;re yours, until you turn them off or sign out. If you turn them off or say no to our offer, it remembers that,
          so we don&apos;t ask again. No analytics or tracking.
        </p>
      </Section>

      <Section title="Sign-in requests">
        <p>
          Sign-in links are limited per network address. With each link we keep a one-way hash of the address it was asked from: not the
          address itself, though it could be matched back to it. It goes with the link, in the nightly clean-up. The address itself is kept
          only in memory, for a minute.
        </p>
      </Section>

      <Section title="Who sees it">
        <ul className="list-disc pl-5">
          <li>
            Admins: everyone&apos;s email address and roles, whether they&apos;ve signed in yet, requests to join any club, and the results
            a club loads from before it used the app. They see levels and ratings for members and players from past results in every club,
            including how many results counted and the date of the last one.
          </li>
          <li>
            Managers: their club&apos;s members with their email addresses, levels and ratings, and whether they&apos;ve signed in yet,
            requests to join, pre-approved addresses, the players kept from earlier results with their levels and ratings, and who&apos;s
            invited to each of the club&apos;s socials, with their email addresses. For each club rating they can see how many results
            counted and the date of the last one.
          </li>
          <li>
            League managers: the names of the club&apos;s members, to add them to a league, and which of them are league managers too, to
            run a league with them; and the email address, gender and rating of players in their leagues or asking to join one.
          </li>
          <li>
            Social managers: the names of the club&apos;s members, to add them to a social, and which of them are social managers too, to
            run a social with them; and the level, gender and rating of the players on the lists of the socials they run, with how many
            results the rating is from, and who&apos;s invited to those socials, by name. For each week they see who said they&apos;re out
            and who hasn&apos;t replied, of those who follow the social or, if only those invited can see it, of everyone invited, by name,
            as the club&apos;s managers and Admins do. Never an email address.
          </li>
          <li>
            Coaching managers, the club&apos;s managers and Admins: who&apos;s in, a maybe or out for each week of coaching, and which of
            those who follow it haven&apos;t replied, by name. A session can be for some levels only, which gives a rough idea of theirs.
          </li>
          <li>
            Other members: players&apos; names in clubs and leagues, and their games and scores. A league says who runs it, by name. A
            game&apos;s agreed date, start time and court note are seen by its league, and so is who confirmed its score, or what they said
            instead. Each week of a social shows its list, its draw and its scores by name, guests included, to the club, and where it keeps
            scores and its managers choose to show them, each player&apos;s rating in it, which gives a rough idea of their level. A social
            only those invited can see is shown to them, to whoever runs it, and to Admins. All approved club members can see club stats by
            player, including results from invitation-only socials, challenges that aren&apos;t private and past results added to a Social.
            Names from a spreadsheet stay private until matched to a member. These stats leave out event and guest names. For coaching,
            members see how many are in, not who, and each coach&apos;s name, contact email and the few words about them.
          </li>
          <li>
            Any member of the club, when they pick who to challenge to a game: the names and levels of the club&apos;s other players,
            children&apos;s included. Never an email address.
          </li>
          <li>
            The players in a challenge: that challenge, who&apos;s said yes, and its score. Once its score is settled, the club sees it too,
            unless it&apos;s private: it goes in the club&apos;s stats, and the club&apos;s managers and Admins see who played, when, the
            score, and whether it counts towards ratings. Nobody but its players ever sees a private one.
          </li>
          <li>
            Whoever a social&apos;s manager sends a picture of a week&apos;s draw to, say in the club&apos;s group chat: the names in it,
            guests included, who plays with and against whom, and any scores. They don&apos;t need to be in the club or sign in to see it.
          </li>
          <li>
            The other players in a game: the days and times that suit everyone in it, which shows them where your free times overlap with
            theirs. Your usual week and your whole list of free days are seen by you alone.
          </li>
          <li>
            Substitutes: a player in a game, or its league&apos;s managers, see the names of the club&apos;s members, to pick someone to
            stand in. Someone standing in for a player sees that one game, with its players, score and the days that suit everyone in it,
            but not the rest of the league.
          </li>
        </ul>
        <p>
          Outside the club, nobody, apart from a picture of a draw a manager sends: we don&apos;t sell or share it. The app runs on
          Microsoft Azure, which also sends the emails, with its database at Neon. If you open it at its www. address, Cloudflare sends you
          on to the usual one. Notifications on a phone or browser are carried by its maker&apos;s service: Apple, Google, Mozilla or
          Microsoft. They&apos;re encrypted, so the service can&apos;t read them, and they say what happened without naming anyone.
          {email && " If you email us about your data, it reaches us through Cloudflare."}
        </p>
      </Section>

      <Section title="How long we keep it">
        <p>
          We keep your account while you use the app. An Admin can permanently delete a league or social, including its games, results and
          related updates in the app. Club memberships stay in place. Deleted games no longer count when ratings are next worked out.
        </p>
        <p>
          Updates in the app stay for up to 30 days and show the names they were sent with. A phone or browser you turned notifications on
          for is forgotten when you turn them off or sign out there, or when its notification service tells us it&apos;s gone. An account
          with no sign-in for 24 months is deleted, in the way described below: we record when you last signed in for that. An account you
          have never signed in to is kept, as when a manager adds you and records your scores. A guest&apos;s name is kept with their
          social&apos;s week for up to 24 months, then shown as &ldquo;Guest&rdquo;. Club managers and Admins can link a guest’s games to
          the member who played them, or undo a link. The link counts towards that player’s stats and ratings even after the guest name is
          forgotten. It doesn’t give access to the social. A club&apos;s results from before it used the app are kept until an Admin removes
          them, and none goes back more than two years from when they were loaded. Who&apos;s invited to a social is kept as long as the
          social is, and an invitation counts only while that player is a member of the club. Replies to a week of coaching go after 30
          days. A challenge goes 30 days after someone says no or cancels it, or else 30 days after its date, or after the last score the
          two sides couldn&apos;t agree on. One whose score the other side said yes to, or didn&apos;t answer within 3 days, is kept as a
          league&apos;s results are, so its players can look back at it. Unless it&apos;s private, it&apos;s also kept for the club&apos;s
          stats and its managers&apos; list, and for ratings if it counts towards them. A coach&apos;s details go when the club takes them
          off. Backups of the database are kept for up to three weeks.
        </p>
      </Section>

      <Section title="Seeing, correcting or deleting your data">
        <p>
          Email {contact}, and we&apos;ll do it. When an account is deleted, its login goes, with any phone or browser it had notifications
          on for, and its players are kept as &ldquo;Former player&rdquo;, so other members&apos; results stay correct. The days they picked
          and their usual week go, and so do their replies to coaching and to socials still to come. Their replies to socials already played
          stay, as &ldquo;Former player&rdquo;. Their challenges still to play are cancelled, and go after 30 days. Those with a score
          that&apos;s kept stay, as &ldquo;Former player&rdquo;.
        </p>
      </Section>

      <Section title="Objecting">
        <p>
          You can object to how we use your data, your rating included. Email {contact} and tell us why. We&apos;ll weigh it up and tell you
          what we decide.
        </p>
      </Section>
    </main>
  );
}

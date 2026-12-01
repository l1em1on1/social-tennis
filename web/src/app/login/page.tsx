import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { ErrorState } from "@/components/ui/states";
import { api } from "@/lib/api/client";
import { CLIENT_ADDRESS_HEADER, clientAddress } from "@/lib/client-address";
import { isJoinCode } from "@/lib/join";
import { BallMark } from "@/components/shell/ball-mark";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Log in" };

/** The rest of a /login address: a join link's code (#222) stays with every answer. */
const withJoin = (query: string, join: string | undefined) => `/login?${query}${join ? `&join=${join}` : ""}`;

async function requestMagicLink(formData: FormData) {
  "use server";
  const email = formData.get("email");
  // From a Club join link (#222): the emailed link brings them back to it.
  const code = formData.get("join");
  const join = isJoinCode(code) ? code : undefined;
  if (typeof email !== "string" || email.length === 0) {
    redirect(withJoin("error=invalid-email", join));
  }

  // The API limits requests per client (#108); it can't see the browser itself.
  const address = clientAddress((await headers()).get("x-forwarded-for"));
  const { response } = await api.POST("/auth/magic-link", {
    body: { email, join },
    headers: address ? { [CLIENT_ADDRESS_HEADER]: address } : undefined,
  });
  if (response.status === 429) {
    redirect(withJoin("error=try-later", join));
  }
  if (response.status === 503) {
    redirect(withJoin("error=send-failed", join));
  }
  if (response.ok) {
    redirect(withJoin(`sent=${encodeURIComponent(email)}`, join));
  }
  // 400 is the API rejecting the address. Anything else is our fault, and
  // must not be blamed on what the person typed.
  redirect(withJoin(response.status === 400 ? "error=invalid-email" : "error=unexpected", join));
}

const errors: Record<string, { title: string; description: string }> = {
  "invalid-email": { title: "Hmm, that email didn't work", description: "Check it for typos, then try again." },
  "try-later": {
    title: "Hmm, that's a lot of sign-in links",
    description: "Give it a minute, then try again.",
  },
  "send-failed": {
    title: "Hmm, the email didn't go",
    description: "Nothing was sent. Try again in a moment.",
  },
  unexpected: {
    title: "Hmm, something went wrong",
    description: "That's on us, not you. Try again in a moment.",
  },
  "invalid-link": {
    title: "Hmm, that link didn't work",
    description: "It may be used already, too old, or cut short. Get a fresh one below.",
  },
};

/**
 * `sent` arrives in the URL, so anyone can link to /login?sent=<any text>. It
 * is shown back only if it looks like an email address (#53): otherwise the
 * page would display a stranger's chosen words on this site's address.
 */
const looksLikeEmail = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 320 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { sent, error, join: joinParam } = await searchParams;
  const sentTo = looksLikeEmail(sent) ? sent : undefined;
  const join = isJoinCode(joinParam) ? joinParam : undefined;
  const problem = typeof error === "string" ? errors[error] : undefined;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
      <h1 className="flex items-center gap-3 font-display text-4xl leading-none font-black text-accent uppercase">
        <BallMark className="size-9" />
        Hits & Giggles
      </h1>

      {sentTo ? (
        <Card title="Check your email">
          <p className="text-fg-muted">
            We&apos;ve sent a sign-in link to <strong className="text-fg">{sentTo}</strong>. It works once, so use it
            soon.
          </p>
        </Card>
      ) : (
        <form action={requestMagicLink} className="flex flex-col gap-4">
          {problem && <ErrorState title={problem.title} description={problem.description} />}
          {join && (
            <>
              <input type="hidden" name="join" value={join} />
              <p className="text-fg-muted">Sign in first, then you can ask to join the club.</p>
            </>
          )}
          <Field id="email" label="Email address" hint="We'll email you a link to sign in. No password needed.">
            {(control) => (
              <Input {...control} name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
            )}
          </Field>
          <SubmitButton fullWidth pendingLabel="Sending…">
            Email me a sign-in link
          </SubmitButton>
        </form>
      )}
      <Link href="/privacy" className="text-center text-sm text-fg-muted underline">
        Privacy notice
      </Link>
    </main>
  );
}

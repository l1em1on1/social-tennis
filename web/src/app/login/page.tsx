import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { CLIENT_ADDRESS_HEADER, clientAddress } from "@/lib/client-address";
import { isJoinCode } from "@/lib/join";
import { BallMark } from "@/components/shell/ball-mark";
import { SignInForm, type SignInState } from "./sign-in-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Log in" };

/** The rest of a /login address: a join link's code stays with every answer. */
const withJoin = (query: string, join: string | undefined) => `/login?${query}${join ? `&join=${join}` : ""}`;

async function requestMagicLink(_: SignInState, formData: FormData): Promise<SignInState> {
  "use server";
  const email = formData.get("email");
  // From a Club join link: the emailed link brings them back to it.
  const code = formData.get("join");
  const join = isJoinCode(code) ? code : undefined;
  if (typeof email !== "string" || email.length === 0) {
    redirect(withJoin("error=invalid-email", join));
  }

  // The API limits requests per client; it can't see the browser itself.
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
    return { sentTo: email };
  }
  // 400 is the API rejecting the address. Anything else is our fault, and
  // must not be blamed on what the person typed.
  redirect(withJoin(response.status === 400 ? "error=invalid-email" : "error=unexpected", join));
}

const errors: Record<string, { title: string; description: string }> = {
  "invalid-email": { title: "That email didn't work", description: "Check it for typos, then try again." },
  "try-later": {
    title: "That's a lot of sign-in links",
    description: "Give it a minute, then try again.",
  },
  "send-failed": {
    title: "The email didn't go",
    description: "Nothing was sent. Try again in a moment.",
  },
  unexpected: {
    title: "Something went wrong",
    description: "That's on us, not you. Try again in a moment.",
  },
  "invalid-link": {
    title: "That link didn't work",
    description: "It may be used already, too old, or cut short. Get a fresh one below.",
  },
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, join: joinParam } = await searchParams;
  const join = isJoinCode(joinParam) ? joinParam : undefined;
  // Own keys only: a plain lookup would also find "toString" and the like.
  const problem = typeof error === "string" && Object.hasOwn(errors, error) ? errors[error] : undefined;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
      <h1 className="flex items-center gap-3 font-display text-4xl leading-none font-black text-accent uppercase">
        <BallMark className="size-9" />
        Hits & Giggles
      </h1>

      <SignInForm action={requestMagicLink} join={join} problem={problem} />
      <Link href="/privacy" className="text-center text-sm text-fg-muted underline">
        Privacy notice
      </Link>
    </main>
  );
}

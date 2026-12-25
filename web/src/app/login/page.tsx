import type { ReactNode } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { CLIENT_ADDRESS_HEADER, clientAddress } from "@/lib/client-address";
import { isJoinCode, joinPath, loginPath } from "@/lib/join";
import { keepSignInRequest, signInRequestKeys } from "@/lib/sign-in-requests";
import { startSession } from "@/lib/start-session";
import { BallMark } from "@/components/shell/ball-mark";
import { type CodeState, type Problem, SignInForm, type SignInState } from "./sign-in-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Log in" };

/**
 * Emails a sign-in link and code to this address, and keeps the request's key, so that this browser can use the code.
 * The form's other buttons ask for another email, or go to typing a code already sent.
 */
async function requestMagicLink(_: SignInState, formData: FormData): Promise<SignInState> {
  "use server";
  if (formData.has("again")) {
    return { again: true };
  }

  if (formData.has("have-code")) {
    return {};
  }

  const email = formData.get("email");
  // From a Club join link: the emailed link brings them back to it.
  const code = formData.get("join");
  const join = isJoinCode(code) ? code : undefined;
  if (typeof email !== "string" || email.length === 0) {
    return { problem: errors["invalid-email"] };
  }

  // The API limits requests per client; it can't see the browser itself.
  const address = clientAddress((await headers()).get("x-forwarded-for"));
  const { data, response } = await api.POST("/auth/magic-link", {
    body: { email, join },
    headers: address ? { [CLIENT_ADDRESS_HEADER]: address } : undefined,
  });
  if (response.ok) {
    // None from an API of the release before codes, for the moments a deploy runs both: its email has only the link.
    if (data) {
      await keepSignInRequest(data);
      // Off the address that says a link failed, which would say so again, in place of asking for the code, if the
      // page is opened again.
      if (formData.has("after-failed-link")) {
        redirect(loginPath(join));
      }
    }
    return { sentTo: email };
  }
  if (response.status === 429) {
    return { problem: errors["try-later"] };
  }
  if (response.status === 503) {
    return { problem: errors["send-failed"] };
  }
  // 400 is the API rejecting the address. Anything else is our fault, and
  // must not be blamed on what the person typed.
  return { problem: errors[response.status === 400 ? "invalid-email" : "unexpected"] };
}

/** Signs in with the emailed code. It works only with what this browser was given when it asked for an email. */
async function signInWithCode(_: CodeState, formData: FormData): Promise<CodeState> {
  "use server";
  const code = formData.get("code");
  const requestKeys = await signInRequestKeys();
  if (typeof code !== "string" || requestKeys.length === 0) {
    return { problem: errors["invalid-code"] };
  }

  const { data, response } = await api.POST("/auth/sessions/code", { body: { requestKeys, code } });
  if (!data) {
    return { problem: errors[response.status === 401 ? "invalid-code" : "unexpected"] };
  }

  await startSession(data);
  const join = formData.get("join");
  redirect(isJoinCode(join) ? joinPath(join) : "/");
}

/**
 * Why a try didn't work. Asking for a link answers through the form's state, so the page's address keeps no error
 * a later try has got past. Only a link that failed arrives by address (`?error=invalid-link`, from /auth/verify).
 */
const errors = {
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
  "invalid-code": {
    title: "That code didn't work",
    description: "Check it against the newest email. After a few tries or a few minutes it stops working, so ask for a new one.",
  },
  "invalid-link": {
    title: "That link didn't work",
    description: "It may be used already, too old, or cut short. Get a fresh one below.",
  },
} satisfies Record<string, Problem>;

/**
 * Signing in by email: asking for the link, then typing the code it came with. Whoever came from a Club's join link
 * goes back to it after.
 */
export default async function LoginPage({ searchParams }: PageProps<"/login">): Promise<ReactNode> {
  const { error, join: joinParam } = await searchParams;
  const join = isJoinCode(joinParam) ? joinParam : undefined;
  const problem = error === "invalid-link" ? errors[error] : undefined;
  // Asked already, perhaps before the phone closed the app to open the email. A link that failed asks afresh.
  const awaitingCode = !problem && (await signInRequestKeys()).length > 0;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
      <h1 className="flex items-center gap-3 font-display text-4xl leading-none font-black text-accent uppercase">
        <BallMark className="size-9" />
        Hits & Giggles
      </h1>

      <SignInForm action={requestMagicLink} codeAction={signInWithCode} awaitingCode={awaitingCode} join={join} problem={problem} />
      <Link href="/privacy" className="text-center text-sm text-fg-muted underline">
        Privacy notice
      </Link>
    </main>
  );
}

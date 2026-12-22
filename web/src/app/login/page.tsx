import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { CLIENT_ADDRESS_HEADER, clientAddress } from "@/lib/client-address";
import { isJoinCode, joinPath } from "@/lib/join";
import { cookieOptions, signInRequestCookie } from "@/lib/session";
import { startSession } from "@/lib/start-session";
import { BallMark } from "@/components/shell/ball-mark";
import { type CodeState, type Problem, SignInForm, type SignInState } from "./sign-in-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Log in" };

async function requestMagicLink(_: SignInState, formData: FormData): Promise<SignInState> {
  "use server";
  if (formData.has("again")) {
    (await cookies()).delete({ name: signInRequestCookie(), ...cookieOptions() });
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
      (await cookies()).set(signInRequestCookie(), data.requestKey, { ...cookieOptions(), expires: new Date(data.expiresAt) });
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

/** Signs in with the emailed code. It works only with what this browser was given when it asked for the email. */
async function signInWithCode(_: CodeState, formData: FormData): Promise<CodeState> {
  "use server";
  const code = formData.get("code");
  const requestKey = (await cookies()).get(signInRequestCookie())?.value;
  if (typeof code !== "string" || !requestKey) {
    return { problem: errors["invalid-code"] };
  }

  const { data, response } = await api.POST("/auth/sessions/code", { body: { requestKey, code } });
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

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, join: joinParam } = await searchParams;
  const join = isJoinCode(joinParam) ? joinParam : undefined;
  const problem = error === "invalid-link" ? errors[error] : undefined;
  // Asked already, perhaps before the phone closed the app to open the email. A link that failed asks afresh.
  // By its value: as an action that deletes it renders the page again, the cookie is still listed, empty.
  const awaitingCode = !problem && Boolean((await cookies()).get(signInRequestCookie())?.value);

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

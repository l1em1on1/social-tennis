import { APP_NAME } from "@/words/app";
import { signInWords } from "@/words/sign-in";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { api } from "@/lib/api/client";
import { isJoinCode, joinPath } from "@/lib/join";
import { startSession } from "@/lib/start-session";
import { BallMark } from "@/components/shell/ball-mark";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: signInWords.signIn,
  // The address of this page is the credential until the button is pressed.
  referrer: "no-referrer",
  robots: { index: false },
};

/** Invalid, used or expired links go back to /login, which says so. */
async function signIn(formData: FormData): Promise<void> {
  "use server";
  const token = formData.get("token");
  // Signing in from a Club join link goes back to it.
  const join = formData.get("join");
  const failed = isJoinCode(join) ? `/login?error=invalid-link&join=${join}` : "/login?error=invalid-link";
  if (typeof token !== "string" || token.length === 0) {
    redirect(failed);
  }

  const { data, response } = await api.POST("/auth/sessions", { body: { token } });
  if (!response.ok || !data) {
    redirect(failed);
  }

  await startSession(data);
  redirect(isJoinCode(join) ? joinPath(join) : "/");
}

/**
 * Opening the emailed link redeems nothing: mail scanners and link previewers
 * follow GETs, and would otherwise use up the single-use token before its owner
 * clicks. Only the button's POST redeems it.
 */
export default async function VerifyPage({ searchParams }: PageProps<"/auth/verify">): Promise<ReactNode> {
  const { token, join } = await searchParams;
  if (typeof token !== "string" || token.length === 0) {
    redirect(isJoinCode(join) ? `/login?error=invalid-link&join=${join}` : "/login?error=invalid-link");
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
      <h1 className="flex items-center gap-3 font-display text-4xl leading-none font-black text-accent uppercase">
        <BallMark className="size-9" />
        {APP_NAME}
      </h1>
      <Card title={signInWords.finish}>
        <p className="text-fg-muted">{signInWords.device}</p>
        <form action={signIn} className="mt-4">
          <input type="hidden" name="token" value={token} />
          {isJoinCode(join) && <input type="hidden" name="join" value={join} />}
          <SubmitButton fullWidth pendingLabel={signInWords.signingIn}>
            {signInWords.signIn}
          </SubmitButton>
        </form>
      </Card>
    </main>
  );
}

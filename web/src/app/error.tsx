"use client";
import { APP_NAME } from "@/words/app";
import { pageErrorWords } from "@/words/page-errors";

import type { ReactNode } from "react";
import { RetryButton } from "@/components/ui/retry-button";
import { ErrorState } from "@/components/ui/states";
import { PageTitle } from "@/components/shell/page-title";

/**
 * Root error boundary. A segment's error.tsx sits *inside* its layout, so a
 * throw from the (app) layout itself — `getViewer()` when /auth/me fails —
 * skips `(app)/error.tsx` and lands here. No shell: the layout that draws it
 * is what failed.
 */
export default function RootError({ retry }: { error: Error & { digest?: string }; retry: () => void }): ReactNode {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
      <PageTitle>{APP_NAME}</PageTitle>
      <ErrorState title={pageErrorWords.app} description={pageErrorWords.retryHint} action={<RetryButton retry={retry} />} />
    </main>
  );
}

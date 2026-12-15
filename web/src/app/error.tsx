"use client";

import { RetryButton } from "@/components/ui/retry-button";
import { ErrorState } from "@/components/ui/states";
import { PageTitle } from "@/components/shell/page-title";

/**
 * Root error boundary. A segment's error.tsx sits *inside* its layout, so a
 * throw from the (app) layout itself — `getViewer()` when /auth/me fails —
 * skips `(app)/error.tsx` and lands here. No shell: the layout that draws it
 * is what failed.
 */
export default function RootError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
      <PageTitle>Hits & Giggles</PageTitle>
      <ErrorState
        title="Something went wrong"
        description="The app didn't load. The server's usually back in a moment, so try again."
        action={<RetryButton retry={retry} />}
      />
    </main>
  );
}

"use client";

import { RetryButton } from "@/components/ui/retry-button";
import { ErrorState } from "@/components/ui/states";

/** Error boundary for signed-in pages: say what happened, offer a retry. */
export default function AppError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <ErrorState
      title="Something went wrong"
      description="This page didn't load. The server's usually back in a moment, so try again."
      action={<RetryButton retry={retry} />}
    />
  );
}

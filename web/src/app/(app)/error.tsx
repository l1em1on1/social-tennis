"use client";

import type { ReactNode } from "react";
import { RetryButton } from "@/components/ui/retry-button";
import { ErrorState } from "@/components/ui/states";

/** Error boundary for signed-in pages: say what happened, offer a retry. */
export default function AppError({ retry }: { error: Error & { digest?: string }; retry: () => void }): ReactNode {
  return (
    <ErrorState title="This page didn't load" description="Give it a moment, then tap Try again." action={<RetryButton retry={retry} />} />
  );
}

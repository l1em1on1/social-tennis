"use client";
import { pageErrorWords } from "@/words/page-errors";

import type { ReactNode } from "react";
import { RetryButton } from "@/components/ui/retry-button";
import { ErrorState } from "@/components/ui/states";

export default function AppError({ retry }: { error: Error & { digest?: string }; retry: () => void }): ReactNode {
  return (
    <ErrorState title={pageErrorWords.page} description={pageErrorWords.retryHint} action={<RetryButton retry={retry} />} />
  );
}

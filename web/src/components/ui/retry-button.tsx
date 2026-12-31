import { pageErrorWords } from "@/words/page-errors";
// For the error boundaries alone, which are client components: so not an entry of its own ("use client").
import { useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * `retry()`, not `reset()`: reset only clears the boundary's state, so a failed
 * Server Component would fail again without re-fetching (Next.js 16 error.js
 * docs).
 */
export function RetryButton({ retry }: { retry: () => void }): ReactNode {
  const [retrying, startRetry] = useTransition();

  return (
    <Button variant="secondary" disabled={retrying} aria-busy={retrying || undefined} onClick={() => startRetry(() => retry())}>
      {retrying && <Spinner />}
      {pageErrorWords.retry}
    </Button>
  );
}

// For the error boundaries alone, which are client components: so not an entry of its own ("use client").
import { useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * An error boundary's Try again. `retry()`, not `reset()`: reset only clears the boundary's state, so a failed Server
 * Component (say, a transient /clubs fetch) would fail again without re-fetching (Next.js 16 error.js docs). The retry
 * re-fetches the page from the server, and the button shows that it is happening.
 */
export function RetryButton({ retry }: { retry: () => void }): ReactNode {
  const [retrying, startRetry] = useTransition();

  return (
    <Button variant="secondary" disabled={retrying} aria-busy={retrying || undefined} onClick={() => startRetry(() => retry())}>
      {retrying && <Spinner />}
      Try again
    </Button>
  );
}

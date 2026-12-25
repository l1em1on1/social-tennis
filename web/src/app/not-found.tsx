import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { PageTitle } from "@/components/shell/page-title";

/** The page for an address that isn't there, or isn't this User's to see: it doesn't say which (ADR-0017). */
export default function NotFound(): ReactNode {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
      <PageTitle>Page not found</PageTitle>
      <EmptyState
        title="Nothing here"
        description="This page doesn't exist, or it isn't yours to see."
        action={<ButtonLink href="/">Go to Home</ButtonLink>}
      />
    </main>
  );
}

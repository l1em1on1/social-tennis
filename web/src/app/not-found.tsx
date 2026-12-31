import { pageErrorWords } from "@/words/page-errors";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { PageTitle } from "@/components/shell/page-title";

export default function NotFound(): ReactNode {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
      <PageTitle>{pageErrorWords.missing}</PageTitle>
      <EmptyState
        title={pageErrorWords.empty}
        description={pageErrorWords.privatePage}
        action={<ButtonLink href="/">{pageErrorWords.home}</ButtonLink>}
      />
    </main>
  );
}

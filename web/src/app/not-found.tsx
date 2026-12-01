import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4 py-8">
      <h1 className="text-4xl leading-none font-black">Page not found</h1>
      <EmptyState
        title="Hmm, nothing here"
        description="This page doesn't exist, or it isn't yours to see."
        action={<ButtonLink href="/">Go to Home</ButtonLink>}
      />
    </main>
  );
}

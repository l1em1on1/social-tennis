import type { ReactNode } from "react";
import Link from "next/link";
import { cx } from "@/lib/cx";
import { footerWords } from "@/words/footer";

export function FooterLinks({ className }: { className?: string }): ReactNode {
  return (
    <div className={cx("flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-fg-muted", className)}>
      <Link href="/privacy" className="underline">
        {footerWords.privacy}
      </Link>
      <a href="https://l1em1on1.github.io/social-tennis/" className="underline">
        {footerWords.guides}
      </a>
    </div>
  );
}

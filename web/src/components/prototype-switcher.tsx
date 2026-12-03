"use client";

// PROTOTYPE — throwaway (branch prototype/social-draw-courts). Never merge into main.

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * The prototype's floating switcher: ← and → (buttons or keys) cycle `?variant=`, kept in the URL so a variant can be
 * shared and survives a reload. The page reads the variant and passes it in, so this needs no `useSearchParams`.
 * Hidden in a production build.
 */
export function PrototypeSwitcher({ variants, current }: { variants: { key: string; name: string }[]; current: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const index = Math.max(
    0,
    variants.findIndex((variant) => variant.key === current),
  );

  const go = (step: number) => {
    const next = variants[(index + step + variants.length) % variants.length];
    router.replace(`${pathname}?variant=${next.key}`, { scroll: false });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (process.env.NODE_ENV === "production") return null;
  const variant = variants[index];
  return (
    <div data-prototype-switcher className="fixed inset-x-0 bottom-20 z-50 flex justify-center md:bottom-6">
      <div className="flex items-center gap-1 rounded-full bg-[#000] px-2 py-1 text-sm font-semibold text-[#fff] shadow-2xl ring-2 ring-[#d946ef]">
        <button type="button" onClick={() => go(-1)} className="rounded-full px-3 py-1 hover:bg-[#fff]/20" aria-label="Previous variant">
          ←
        </button>
        <span className="px-2 whitespace-nowrap">
          {variant.key} — {variant.name}
        </span>
        <button type="button" onClick={() => go(1)} className="rounded-full px-3 py-1 hover:bg-[#fff]/20" aria-label="Next variant">
          →
        </button>
      </div>
    </div>
  );
}

// For client components alone, which hand it their handlers: so not an entry of its own ("use client").
import { type ReactNode, type Ref, useEffect, useEffectEvent, useId } from "react";

/** Said on the window when a bar shows, with its id, so any other lets go. */
const PICKED = "pick-bar:picked";

/**
 * The bar pinned above the nav while a name is picked, waiting for a second tap (#16, the draw; the owner's review of
 * #347, the list): what the second tap does, as seen, and Cancel. Its words are only seen: the page's status line
 * (`statusId`) says them aloud, and Cancel is described by it. Pinned above the nav on a phone, and to the foot of the
 * screen from md, where the nav is in the header, with room left under the last name so it never covers one to tap.
 *
 * One at a time on a page: the draw's and the list's sit side by side, and their bars would stack on one spot. A bar
 * that shows tells the others, which let go of their pick (`onOtherPick`), quietly: what was just picked says itself.
 */
export function PickBar({
  statusId,
  cancelRef,
  onCancel,
  onOtherPick,
  children,
}: {
  statusId: string;
  cancelRef?: Ref<HTMLButtonElement>;
  onCancel: () => void;
  onOtherPick: () => void;
  children: ReactNode;
}) {
  const self = useId();
  const otherPicked = useEffectEvent((event: Event) => {
    if ((event as CustomEvent<string>).detail !== self) onOtherPick();
  });
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(PICKED, { detail: self }));
    window.addEventListener(PICKED, otherPicked);
    return () => window.removeEventListener(PICKED, otherPicked);
  }, [self]);
  return (
    <>
      <div aria-hidden="true" className="h-16" />
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom)+0.5rem)] z-20 px-4 md:bottom-4">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3 rounded-md border border-[#fff]/20 bg-[#0b1f3a] px-4 py-2 text-sm text-[#fff] shadow-card md:max-w-xl [&_:focus-visible]:outline-ball">
          <p aria-hidden="true">{children}</p>
          <button
            ref={cancelRef}
            type="button"
            aria-describedby={statusId}
            onClick={onCancel}
            className="min-h-11 shrink-0 rounded-md border border-[#fff]/60 px-3 font-semibold transition-colors hover:bg-[#fff]/10"
          >
            Cancel
          </button>
        </div>
      </div>
    </>
  );
}

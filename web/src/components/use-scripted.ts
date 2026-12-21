"use client";

import { useSyncExternalStore } from "react";

// The server and the first hydration render agree on native form controls.
const subscribe = () => () => {};
export function useScripted() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

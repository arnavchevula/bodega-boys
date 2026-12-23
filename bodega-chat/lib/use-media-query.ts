import { useCallback, useSyncExternalStore } from "react";

// Kept out of lib/utils.ts: server components import utils, and the server
// build of React has no client hooks.
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      console.log(mql);

      return () => mql.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches, // browser
    () => false, // server render: assume mobile
  );
}

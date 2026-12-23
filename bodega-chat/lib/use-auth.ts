import { useSyncExternalStore } from "react";
import { getBrowserSupabase } from "@/lib/supabase-browser";

let userId: string | null = null;

function subscribe(onChange: () => void) {
  const { data } = getBrowserSupabase().auth.onAuthStateChange(
    (_event, session) => {
      userId = session?.user.id ?? null;
      onChange();
    },
  );
  return () => data.subscription.unsubscribe();
}

export function useAuthUserId() {
  return useSyncExternalStore(
    subscribe,
    () => userId, // browser
    () => null, // server render: nobody's signed in
  );
}

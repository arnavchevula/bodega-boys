
  import { createClient, type SupabaseClient } from "@supabase/supabase-js";

  let client: SupabaseClient | null = null;

  // One client per tab: several instances share the same localStorage session
  // and supabase-js warns about multiple GoTrueClient instances.
  export function getBrowserSupabase() {
    if (!client) {
      client = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      );
    }
    return client;
  }
             
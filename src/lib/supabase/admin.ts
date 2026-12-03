import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Cache so repeated calls share one client.
let cached: SupabaseClient | null = null;

/**
 * Service role client. Bypasses row level security, so use it only on the
 * server (the cron route and server scripts). Never import this module from
 * a client component: "server-only" makes that a build error.
 */
export function createAdminClient() {
  if (cached) {
    return cached;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY",
    );
  }

  cached = createClient(url, serviceRoleKey, {
    auth: {
      // Server-side only: no session persistence and no auto refresh.
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return cached;
}

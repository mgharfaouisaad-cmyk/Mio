import { createBrowserClient } from "@supabase/ssr";
import { resolveMioSupabaseConfig } from "@/lib/supabase/mio-config";

let mioBrowserClient: ReturnType<typeof createBrowserClient> | null = null;
let legacyBrowserClient: ReturnType<typeof createBrowserClient> | null = null;

/** Mio-only client. It fails closed unless an explicitly identified, non-shared project is configured. */
export function getSupabaseBrowserClient() {
  const config = resolveMioSupabaseConfig(process.env);
  if (!config.ok) return null;
  mioBrowserClient ??= createBrowserClient(config.url, config.key);
  return mioBrowserClient;
}

/**
 * Compatibility accessor for retained legacy Benchmark screens only.
 * Mio modules must never import or call this function.
 */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase Benchmark historique non configuré.");
  }
  legacyBrowserClient ??= createBrowserClient(url, key);
  return legacyBrowserClient;
}

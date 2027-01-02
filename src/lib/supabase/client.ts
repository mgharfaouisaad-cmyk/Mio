import { createBrowserClient } from "@supabase/ssr";
import { getMioSupabaseConfigFromEnvironment } from "@/lib/supabase/mio-config";

let mioBrowserClient: ReturnType<typeof createBrowserClient> | null = null;
let legacyBrowserClient: ReturnType<typeof createBrowserClient> | null = null;

/** Mio-only client. It connects only to the audited project and uses the mio schema. */
export function getSupabaseBrowserClient() {
  const config = getMioSupabaseConfigFromEnvironment();
  if (!config.ok) return null;
  mioBrowserClient ??= createBrowserClient(config.url, config.key, {
    db: { schema: "mio" },
  });
  return mioBrowserClient;
}

/** Compatibility accessor for retained legacy Benchmark screens only. Mio modules must not call it. */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase Benchmark historique non configuré.");
  legacyBrowserClient ??= createBrowserClient(url, key);
  return legacyBrowserClient;
}

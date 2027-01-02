import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getMioSupabaseConfigFromEnvironment } from "@/lib/supabase/mio-config";

/** Server-side Mio client; never falls back to the legacy Benchmark project. */
export async function getSupabaseServerClient() {
  const config = getMioSupabaseConfigFromEnvironment();
  if (!config.ok) return null;
  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    db: { schema: "mio" },
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll(cookiesToSet) {
        try { cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); }
        catch { /* Server Components may not be able to mutate cookies. */ }
      },
    },
  });
}

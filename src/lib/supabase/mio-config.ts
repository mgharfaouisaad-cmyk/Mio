export type MioSupabaseConfig =
  | { ok: true; url: string; key: string; projectRef: string }
  | { ok: false; reason: "missing_configuration" | "invalid_url" | "insecure_url" | "project_ref_mismatch" | "project_not_verified" };

/**
 * Explicitly approved for logical isolation after a read-only audit:
 * - dedicated PostgreSQL schema: mio
 * - PostgREST exposes mio
 * - anon has no USAGE on schema mio
 * - authenticated has USAGE and table-level CRUD grants
 * - all 10 Mio tables have RLS with owner-scoped policies
 * - Mio browser/server clients use only the publishable key and authenticated user session
 *
 * This is logical isolation, not physical project isolation. Benchmark and EnterOS
 * objects remain in their own schemas and are not accessed by Mio's repository.
 */
const LOGICALLY_ISOLATED_MIO_PROJECT_REFS = new Set([
  "thrgplygafnwuntqyqoq",
]);
const PROJECT_REF_PATTERN = /^[a-z0-9]{20}$/i;

/** Resolve only an explicitly configured and audited Mio project. */
export function resolveMioSupabaseConfig(
  env: Record<string, string | undefined>,
  verifiedProjectRefs: Iterable<string> = LOGICALLY_ISOLATED_MIO_PROJECT_REFS
): MioSupabaseConfig {
  const url = env.NEXT_PUBLIC_MIO_SUPABASE_URL?.trim();
  const key = env.NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY?.trim();
  const projectRef = env.NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF?.trim().toLowerCase();

  if (!url || !key || !projectRef) return { ok: false, reason: "missing_configuration" };
  if (!PROJECT_REF_PATTERN.test(projectRef)) return { ok: false, reason: "invalid_url" };
  if (!new Set(Array.from(verifiedProjectRefs, value => value.toLowerCase())).has(projectRef)) {
    return { ok: false, reason: "project_not_verified" };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }

  if (parsed.protocol !== "https:") return { ok: false, reason: "insecure_url" };
  if (parsed.hostname.toLowerCase() !== `${projectRef}.supabase.co` || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    return { ok: false, reason: "project_ref_mismatch" };
  }

  return { ok: true, url: parsed.origin, key, projectRef };
}

/**
 * Keep direct process.env references: Next.js statically inlines public variables
 * into browser bundles only for direct property access.
 */
export function getMioSupabaseConfigFromEnvironment(): MioSupabaseConfig {
  return resolveMioSupabaseConfig({
    NEXT_PUBLIC_MIO_SUPABASE_URL: process.env.NEXT_PUBLIC_MIO_SUPABASE_URL,
    NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF: process.env.NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF,
  });
}

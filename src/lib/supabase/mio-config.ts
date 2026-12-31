export type MioSupabaseConfig =
  | { ok: true; url: string; key: string; projectRef: string }
  | { ok: false; reason: "missing_configuration" | "invalid_url" | "insecure_url" | "project_ref_mismatch" | "shared_project_blocked" | "project_not_verified" };

const BLOCKED_SHARED_PROJECT_REFS = new Set(["thrgplygafnwuntqyqoq"]);
// Intentionally empty until a physically dedicated Mio project is independently inspected.
const VERIFIED_MIO_PROJECT_REFS = new Set<string>();
const PROJECT_REF_PATTERN = /^[a-z0-9]{20}$/i;

/** Resolve only an explicitly configured project whose physical isolation has been verified. */
export function resolveMioSupabaseConfig(
  env: Record<string, string | undefined>,
  verifiedProjectRefs: Iterable<string> = VERIFIED_MIO_PROJECT_REFS
): MioSupabaseConfig {
  const url = env.NEXT_PUBLIC_MIO_SUPABASE_URL?.trim();
  const key = env.NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY?.trim();
  const projectRef = env.NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF?.trim().toLowerCase();

  if (!url || !key || !projectRef) return { ok: false, reason: "missing_configuration" };
  if (!PROJECT_REF_PATTERN.test(projectRef)) return { ok: false, reason: "invalid_url" };
  if (BLOCKED_SHARED_PROJECT_REFS.has(projectRef)) return { ok: false, reason: "shared_project_blocked" };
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

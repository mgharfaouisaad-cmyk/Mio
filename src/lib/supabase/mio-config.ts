export type MioSupabaseConfig =
  | { ok: true; url: string; key: string; projectRef: string }
  | { ok: false; reason: "missing_configuration" | "invalid_url" | "insecure_url" | "project_ref_mismatch" | "shared_project_blocked" };

const BLOCKED_SHARED_PROJECT_REFS = new Set(["thrgplygafnwuntqyqoq"]);
const PROJECT_REF_PATTERN = /^[a-z0-9]{20}$/i;

/** Resolve only an explicitly configured, isolated Mio Supabase project. */
export function resolveMioSupabaseConfig(
  env: Record<string, string | undefined>
): MioSupabaseConfig {
  const url = env.NEXT_PUBLIC_MIO_SUPABASE_URL?.trim();
  const key = env.NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY?.trim();
  const projectRef = env.NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF?.trim().toLowerCase();

  if (!url || !key || !projectRef) return { ok: false, reason: "missing_configuration" };
  if (!PROJECT_REF_PATTERN.test(projectRef)) return { ok: false, reason: "invalid_url" };
  if (BLOCKED_SHARED_PROJECT_REFS.has(projectRef)) return { ok: false, reason: "shared_project_blocked" };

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
 * Keep these direct process.env references: Next.js statically inlines public
 * environment variables into browser bundles only for direct property access.
 */
export function getMioSupabaseConfigFromEnvironment(): MioSupabaseConfig {
  return resolveMioSupabaseConfig({
    NEXT_PUBLIC_MIO_SUPABASE_URL: process.env.NEXT_PUBLIC_MIO_SUPABASE_URL,
    NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF: process.env.NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF,
  });
}

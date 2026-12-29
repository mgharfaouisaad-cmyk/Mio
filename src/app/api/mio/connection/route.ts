import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reports readiness without revealing project URLs, keys, user IDs or provider errors. */
export async function GET() {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
  if (!configured) {
    return NextResponse.json({
      provider: "supabase",
      configured: false,
      authenticated: false,
      schemaReady: false,
      state: "not_configured",
    });
  }

  const client = await getSupabaseServerClient();
  if (!client) {
    return NextResponse.json({
      provider: "supabase",
      configured: false,
      authenticated: false,
      schemaReady: false,
      state: "not_configured",
    });
  }

  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) {
    return NextResponse.json({
      provider: "supabase",
      configured: true,
      authenticated: false,
      schemaReady: false,
      state: "authentication_required",
    });
  }

  const { error: schemaError } = await client
    .schema("mio").from("projects")
    .select("id")
    .limit(1);

  if (schemaError) {
    const missingSchema = schemaError.code === "42P01" || schemaError.code === "PGRST205";
    return NextResponse.json({
      provider: "supabase",
      configured: true,
      authenticated: true,
      schemaReady: false,
      state: missingSchema ? "migration_required" : "schema_unavailable",
    });
  }

  return NextResponse.json({
    provider: "supabase",
    configured: true,
    authenticated: true,
    schemaReady: true,
    state: "ready",
    schema: "mio",
  });
}

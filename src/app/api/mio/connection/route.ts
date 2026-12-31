import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { resolveMioSupabaseConfig } from "@/lib/supabase/mio-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reports Mio isolation/readiness without revealing project URLs, keys, user IDs or provider errors. */
export async function GET() {
  const config = resolveMioSupabaseConfig(process.env);
  if (!config.ok) {
    return NextResponse.json({
      provider: "supabase",
      configured: false,
      isolated: false,
      authenticated: false,
      schemaReady: false,
      state: "isolation_blocked",
      reason: config.reason,
    }, { status: 503 });
  }

  const client = await getSupabaseServerClient();
  if (!client) {
    return NextResponse.json({
      provider: "supabase", configured: false, isolated: false,
      authenticated: false, schemaReady: false, state: "not_configured",
    }, { status: 503 });
  }

  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError || !auth.user) {
    return NextResponse.json({
      provider: "supabase", configured: true, isolated: true,
      authenticated: false, schemaReady: false, state: "authentication_required",
    });
  }

  const { error: schemaError } = await client.schema("mio").from("projects").select("id").limit(1);
  if (schemaError) {
    const missingSchema = schemaError.code === "42P01" || schemaError.code === "PGRST205";
    return NextResponse.json({
      provider: "supabase", configured: true, isolated: true,
      authenticated: true, schemaReady: false,
      state: missingSchema ? "migration_required" : "schema_unavailable",
    }, { status: 503 });
  }

  return NextResponse.json({
    provider: "supabase", configured: true, isolated: true,
    authenticated: true, schemaReady: true, state: "ready", schema: "mio",
  });
}

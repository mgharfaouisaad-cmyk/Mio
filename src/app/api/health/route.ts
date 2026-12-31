import { NextResponse } from "next/server";
import { getMioSupabaseConfigFromEnvironment } from "@/lib/supabase/mio-config";

export async function GET() {
  const mioConfig = getMioSupabaseConfigFromEnvironment();
  return NextResponse.json({
    app: "GENESIS CORE",
    companion: "Mio",
    status: mioConfig.ok ? "configured" : "blocked",
    mioSupabaseConfigured: mioConfig.ok,
    mioIsolationState: mioConfig.ok ? "dedicated_project_ref_configured" : mioConfig.reason,
    aiConfigured: Boolean(process.env.OPENAI_API_KEY),
    note: "Mio never falls back to legacy Benchmark Supabase environment variables.",
  }, { status: mioConfig.ok ? 200 : 503 });
}

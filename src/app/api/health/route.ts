import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    app: "GENESIS CORE",
    companion: "Mio",
    status: "foundation",
    supabaseConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)),
    aiConfigured: Boolean(process.env.OPENAI_API_KEY),
    note: "No automatic access to ChatGPT conversations or external accounts.",
  });
}

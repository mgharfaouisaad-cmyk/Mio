import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/mio";
  return value;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = safeNextPath(requestUrl.searchParams.get("next"));
  const destination = new URL(next, requestUrl.origin);

  if (!code) {
    destination.searchParams.set("auth_error", "missing_code");
    return NextResponse.redirect(destination);
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    destination.searchParams.set("auth_error", "auth_unavailable");
    return NextResponse.redirect(destination);
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    destination.searchParams.set("auth_error", "confirmation_failed");
    return NextResponse.redirect(destination);
  }

  return NextResponse.redirect(destination);
}

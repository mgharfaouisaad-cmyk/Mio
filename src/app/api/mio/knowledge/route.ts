import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend Mio non configuré." }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const db = supabase.schema("mio");
  const [p, d, m, s, f, w, a] = await Promise.all([
    db.from("projects").select("id,name").eq("owner_id", user.id).order("created_at"),
    db.from("dossiers").select("id,title,description,status,project_id,content").eq("owner_id", user.id).order("updated_at", { ascending: false }),
    db.from("memories").select("id,title,content,category,confidence,status,project_id,source_id").eq("owner_id", user.id).order("updated_at", { ascending: false }),
    db.from("sources").select("id,title,source_type,source_uri,excerpt,project_id,dossier_id").eq("owner_id", user.id).order("captured_at", { ascending: false }),
    db.from("documents").select("id,filename,mime_type,size_bytes,storage_path,project_id,dossier_id,source_id,metadata").eq("owner_id", user.id).order("created_at", { ascending: false }),
    db.from("work_items").select("id,title,content,kind,status,project_id,dossier_id,source_id,created_at,metadata").eq("owner_id", user.id).order("created_at", { ascending: false }),
    db.from("activity").select("id,project_id,entity_type,entity_id,action,details,created_at").eq("owner_id", user.id).order("created_at", { ascending: false }).limit(40),
  ]);
  if ([p,d,m,s,f,w,a].some(result => result.error)) return NextResponse.json({ error: "Lecture de l’espace de connaissance impossible." }, { status: 503 });
  return NextResponse.json({ userId: user.id, projects: p.data ?? [], dossiers: d.data ?? [], memories: m.data ?? [], sources: s.data ?? [], documents: f.data ?? [], workItems: w.data ?? [], activity: a.data ?? [] });
}

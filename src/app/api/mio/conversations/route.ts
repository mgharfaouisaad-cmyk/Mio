import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend GENESIS CORE non configuré." }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  const db = supabase.schema("mio");
  const params = new URL(request.url).searchParams;
  const conversationId = params.get("id");
  const projectId = params.get("projectId");
  if (conversationId) {
    const { data: conversation, error: conversationError } = await db
      .from("conversations")
      .select("id,title,project_id,status,created_at,updated_at")
      .eq("id", conversationId)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (conversationError) return NextResponse.json({ error: "Lecture de la conversation impossible." }, { status: 503 });
    if (!conversation) return NextResponse.json({ error: "Conversation introuvable." }, { status: 404 });
    const expectedProjectId = projectId || null;
    if (conversation.project_id !== expectedProjectId) {
      return NextResponse.json({ error: "Cette conversation n'appartient pas au projet actif." }, { status: 409 });
    }
    const { data: messages, error: messagesError } = await db
      .from("conversation_messages")
      .select("id,role,content,metadata,created_at")
      .eq("conversation_id", conversationId)
      .eq("owner_id", user.id)
      // Fetch the newest 200 messages, then restore chronological display order.
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(200);
    if (messagesError) return NextResponse.json({ error: "Lecture des messages impossible." }, { status: 503 });
    // A response can be durably saved even if the follow-up status update on its
    // user message failed. Derive completion from the linked assistant message so
    // a history refresh never leaves a successfully answered turn looking pending.
    const rows = [...(messages ?? [])].reverse();
    const answeredUserMessageIds = new Set(
      rows
        .filter(message => message.role === "assistant"
          && message.metadata
          && typeof message.metadata === "object"
          && !Array.isArray(message.metadata)
          && typeof (message.metadata as Record<string, unknown>).in_reply_to_message_id === "string")
        .map(message => (message.metadata as Record<string, unknown>).in_reply_to_message_id as string)
    );
    const reconciledMessages = rows.map(message => {
      if (message.role !== "user" || !answeredUserMessageIds.has(message.id)) return message;
      const metadata = message.metadata && typeof message.metadata === "object" && !Array.isArray(message.metadata)
        ? message.metadata as Record<string, unknown> : {};
      if (metadata.delivery_status === "completed") return message;
      return { ...message, metadata: { ...metadata, delivery_status: "completed" } };
    });
    return NextResponse.json({ conversation, messages: reconciledMessages });
  }

  let listQuery = db
    .from("conversations")
    .select("id,title,project_id,status,created_at,updated_at")
    .eq("owner_id", user.id)
    .eq("status", "active");
  if (projectId) {
    listQuery = listQuery.eq("project_id", projectId);
  } else {
    // Unscoped history must never expose threads from another project.
    listQuery = listQuery.is("project_id", null);
  }
  const { data, error } = await listQuery
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: "Liste des conversations indisponible. La migration Mio doit être appliquée." }, { status: 503 });
  return NextResponse.json({ conversations: data ?? [] });
}

export async function POST(request: Request) {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend GENESIS CORE non configuré." }, { status: 503 });
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  let body: { title?: unknown; projectId?: unknown };
  try { body = await request.json() as typeof body; }
  catch { return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 }); }
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 240) : "";
  const projectId = typeof body.projectId === "string" && body.projectId ? body.projectId : null;
  if (!title) return NextResponse.json({ error: "Un titre est requis." }, { status: 400 });
  if (projectId) {
    const { data: ownedProject, error: projectError } = await supabase.schema("mio").from("projects")
      .select("id").eq("id", projectId).eq("owner_id", user.id).maybeSingle();
    if (projectError) return NextResponse.json({ error: "Vérification du projet impossible." }, { status: 503 });
    if (!ownedProject) return NextResponse.json({ error: "Projet introuvable ou accès refusé." }, { status: 404 });
  }

  const { data, error } = await supabase.schema("mio").from("conversations")
    .insert({ owner_id: user.id, project_id: projectId, title })
    .select("id,title,project_id,status,created_at,updated_at")
    .single();
  if (error) return NextResponse.json({ error: "Création impossible. Vérifie la migration et les droits du projet." }, { status: 503 });
  return NextResponse.json({ conversation: data }, { status: 201 });
}

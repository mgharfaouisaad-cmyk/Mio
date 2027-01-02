import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isMioSameOriginMutation, readMioJsonBody } from "@/lib/mio/request-guards.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "mio-private-documents";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  webp: "image/webp", txt: "text/plain",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const validId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);

function safeStoragePath(path: unknown, ownerId: string) {
  return typeof path === "string" && path.startsWith(ownerId + "/") &&
    !path.includes("..") && !path.startsWith("/") && path.length <= 512;
}

async function getContext() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return { error: NextResponse.json({ error: "Backend Mio non configuré." }, { status: 503 }) };
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Authentification requise." }, { status: 401 }) };
  return { supabase, user, db: supabase.schema("mio") };
}

export async function POST(request: Request) {
  if (!isMioSameOriginMutation(request)) return NextResponse.json({ error: "Origine de requête non autorisée." }, { status: 403 });
  const context = await getContext();
  if ("error" in context) return context.error;
  const { supabase, user, db } = context;

  const declaredLength = request.headers.get("content-length");
  if (declaredLength && (!/^\d+$/.test(declaredLength) || Number(declaredLength) > MAX_FILE_SIZE + 64 * 1024)) {
    return NextResponse.json({ error: "Requête trop volumineuse." }, { status: 413 });
  }
  if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("multipart/form-data;")) {
    return NextResponse.json({ error: "Un formulaire multipart est requis." }, { status: 415 });
  }

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: "Formulaire de téléversement invalide." }, { status: 400 }); }
  const file = form.get("file");
  if (!(file instanceof File) || file.size <= 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Fichier vide ou supérieur à 10 Mo." }, { status: 413 });
  }

  const originalName = file.name.trim();
  const extension = originalName.split(".").pop()?.toLowerCase() ?? "";
  const expectedMime = MIME_BY_EXT[extension];
  if (!expectedMime || file.type !== expectedMime) {
    return NextResponse.json({ error: "Format ou type MIME non autorisé." }, { status: 415 });
  }
  const projectRaw = form.get("projectId");
  const dossierRaw = form.get("dossierId");
  const projectId = projectRaw === "" || projectRaw === null ? null : validId(projectRaw) ? projectRaw : undefined;
  const dossierId = dossierRaw === "" || dossierRaw === null ? null : validId(dossierRaw) ? dossierRaw : undefined;
  if (projectId === undefined || dossierId === undefined) return NextResponse.json({ error: "Projet ou dossier invalide." }, { status: 400 });
  if (dossierId && !projectId) return NextResponse.json({ error: "Un projet est requis pour rattacher le dossier." }, { status: 400 });

  if (projectId) {
    const { data, error } = await db.from("projects").select("id").eq("id", projectId).eq("owner_id", user.id).maybeSingle();
    if (error) return NextResponse.json({ error: "Vérification du projet impossible." }, { status: 503 });
    if (!data) return NextResponse.json({ error: "Projet inexistant ou non autorisé." }, { status: 400 });
  }
  if (dossierId) {
    const { data, error } = await db.from("dossiers").select("id,project_id").eq("id", dossierId).eq("owner_id", user.id).maybeSingle();
    if (error) return NextResponse.json({ error: "Vérification du dossier impossible." }, { status: 503 });
    if (!data || data.project_id !== projectId) return NextResponse.json({ error: "Dossier hors du projet actif." }, { status: 400 });
  }

  const safeName = originalName.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-140) || "document";
  const path = [user.id, projectId || "unassigned", crypto.randomUUID() + "-" + safeName].join("/");
  const { data: source, error: sourceError } = await db.from("sources").insert({
    owner_id: user.id, project_id: projectId, dossier_id: dossierId,
    source_type: "uploaded_document", title: originalName, excerpt: "Document privé importé dans Mio.",
  }).select("id").single();
  if (sourceError || !source) return NextResponse.json({ error: "Création de la source documentaire impossible." }, { status: 503 });

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: expectedMime, upsert: false });
  if (uploadError) {
    await db.from("sources").delete().eq("id", source.id).eq("owner_id", user.id);
    return NextResponse.json({ error: "Téléversement du fichier privé impossible." }, { status: 502 });
  }

  const { data: document, error: documentError } = await db.from("documents").insert({
    owner_id: user.id, project_id: projectId, dossier_id: dossierId, source_id: source.id,
    storage_path: path, filename: originalName, mime_type: expectedMime, size_bytes: file.size,
  }).select("id,filename,mime_type,size_bytes,storage_path,project_id,dossier_id,source_id,metadata").single();

  if (documentError || !document) {
    const { error: cleanupError } = await supabase.storage.from(BUCKET).remove([path]);
    if (cleanupError) {
      await db.from("documents").insert({
        owner_id: user.id, project_id: projectId, dossier_id: dossierId, source_id: source.id,
        storage_path: path, filename: originalName, mime_type: expectedMime, size_bytes: file.size,
        metadata: { lifecycle: { status: "cleanup_required", recorded_at: new Date().toISOString() } },
      });
      return NextResponse.json({ error: "Fichier conservé en récupération après échec de création de sa fiche." }, { status: 503 });
    }
    await db.from("sources").delete().eq("id", source.id).eq("owner_id", user.id);
    return NextResponse.json({ error: "Enregistrement du document impossible." }, { status: 503 });
  }

  const { error: activityError } = await db.from("activity").insert({
    owner_id: user.id, project_id: projectId, entity_type: "document", entity_id: document.id,
    action: "upload", details: { filename: originalName, size_bytes: file.size, source_id: source.id },
  });
  return NextResponse.json({ document, activityLogged: !activityError }, { status: 201 });
}

export async function GET(request: Request) {
  const context = await getContext();
  if ("error" in context) return context.error;
  const { supabase, user, db } = context;
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return NextResponse.json({ error: "Identifiant de document invalide." }, { status: 400 });
  const { data: document, error } = await db.from("documents")
    .select("id,storage_path").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Lecture du document impossible." }, { status: 503 });
  if (!document || !safeStoragePath(document.storage_path, user.id)) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  const { data, error: signedError } = await supabase.storage.from(BUCKET).createSignedUrl(document.storage_path, 60);
  if (signedError || !data?.signedUrl) return NextResponse.json({ error: "Lien privé indisponible." }, { status: 502 });
  return NextResponse.json({ signedUrl: data.signedUrl, expiresIn: 60 });
}

export async function DELETE(request: Request) {
  if (!isMioSameOriginMutation(request)) return NextResponse.json({ error: "Origine de requête non autorisée." }, { status: 403 });
  const context = await getContext();
  if ("error" in context) return context.error;
  const { supabase, user, db } = context;
  const parsed = await readMioJsonBody<{ id?: unknown }>(request, 2 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  if (!validId(parsed.value.id)) return NextResponse.json({ error: "Identifiant de document invalide." }, { status: 400 });
  const { data: document, error } = await db.from("documents")
    .select("id,storage_path,project_id").eq("id", parsed.value.id).eq("owner_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Lecture du document impossible." }, { status: 503 });
  if (!document) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  if (!safeStoragePath(document.storage_path, user.id)) return NextResponse.json({ error: "Chemin de stockage non autorisé." }, { status: 403 });

  const { error: storageError } = await supabase.storage.from(BUCKET).remove([document.storage_path]);
  if (storageError) return NextResponse.json({ error: "Fichier privé non supprimé ; sa fiche est conservée." }, { status: 502 });
  const { error: rowError } = await db.from("documents").delete().eq("id", document.id).eq("owner_id", user.id);
  if (rowError) return NextResponse.json({ error: "Fichier Storage supprimé ; nettoyage de sa fiche à terminer." }, { status: 503 });
  const { error: activityError } = await db.from("activity").insert({
    owner_id: user.id, project_id: document.project_id, entity_type: "document",
    entity_id: document.id, action: "delete", details: {},
  });
  return NextResponse.json({ deleted: true, activityLogged: !activityError });
}

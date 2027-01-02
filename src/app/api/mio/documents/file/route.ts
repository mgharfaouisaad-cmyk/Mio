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
type DocumentRequest = {
  action?: unknown; filename?: unknown; mimeType?: unknown; sizeBytes?: unknown;
  projectId?: unknown; dossierId?: unknown; path?: unknown;
};
const validId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
const safeName = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= 255;

function safeStoragePath(path: unknown, ownerId: string, projectId?: string | null) {
  if (typeof path !== "string" || path.length > 512 || path.includes("..") || path.startsWith("/")) return false;
  const parts = path.split("/");
  if (parts.length !== 3 || parts[0] !== ownerId || !/^[0-9a-f-]{36}-[A-Za-z0-9._-]{1,140}$/.test(parts[2])) return false;
  return projectId === undefined || parts[1] === (projectId || "unassigned");
}

async function getContext() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return { error: NextResponse.json({ error: "Backend Mio non configuré." }, { status: 503 }) };
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Authentification requise." }, { status: 401 }) };
  return { supabase, user, db: supabase.schema("mio") };
}

async function validateScope(db: ReturnType<NonNullable<Awaited<ReturnType<typeof getSupabaseServerClient>>>["schema"]>, ownerId: string, projectId: string | null, dossierId: string | null) {
  if (projectId) {
    const { data, error } = await db.from("projects").select("id").eq("id", projectId).eq("owner_id", ownerId).maybeSingle();
    if (error) return "Vérification du projet impossible.";
    if (!data) return "Projet inexistant ou non autorisé.";
  }
  if (dossierId) {
    const { data, error } = await db.from("dossiers").select("id,project_id").eq("id", dossierId).eq("owner_id", ownerId).maybeSingle();
    if (error) return "Vérification du dossier impossible.";
    if (!data || data.project_id !== projectId) return "Dossier hors du projet actif.";
  }
  return null;
}

export async function POST(request: Request) {
  if (!isMioSameOriginMutation(request)) return NextResponse.json({ error: "Origine de requête non autorisée." }, { status: 403 });
  const context = await getContext();
  if ("error" in context) return context.error;
  const { supabase, user, db } = context;
  const parsed = await readMioJsonBody<DocumentRequest>(request, 8 * 1024);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  const body = parsed.value;

  if (body.action === "prepare") {
    if (!safeName(body.filename) || !Number.isSafeInteger(body.sizeBytes) || Number(body.sizeBytes) <= 0 || Number(body.sizeBytes) > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "Nom ou taille de fichier invalide (limite 10 Mo)." }, { status: 400 });
    }
    const filename = body.filename.trim();
    const extension = filename.split(".").pop()?.toLowerCase() ?? "";
    const expectedMime = MIME_BY_EXT[extension];
    if (!expectedMime || body.mimeType !== expectedMime) return NextResponse.json({ error: "Format ou type MIME non autorisé." }, { status: 415 });
    const projectId = body.projectId === null || body.projectId === "" ? null : validId(body.projectId) ? body.projectId : undefined;
    const dossierId = body.dossierId === null || body.dossierId === "" ? null : validId(body.dossierId) ? body.dossierId : undefined;
    if (projectId === undefined || dossierId === undefined) return NextResponse.json({ error: "Projet ou dossier invalide." }, { status: 400 });
    if (dossierId && !projectId) return NextResponse.json({ error: "Un projet est requis pour rattacher le dossier." }, { status: 400 });
    const scopeError = await validateScope(db, user.id, projectId, dossierId);
    if (scopeError) return NextResponse.json({ error: scopeError }, { status: 400 });

    const cleaned = filename.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-140) || "document";
    const path = [user.id, projectId || "unassigned", crypto.randomUUID() + "-" + cleaned].join("/");
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path, { upsert: false });
    if (error || !data?.token) return NextResponse.json({ error: "Autorisation de téléversement privé indisponible." }, { status: 502 });
    return NextResponse.json({ path, token: data.token });
  }

  if (body.action === "abort") {
    if (!safeStoragePath(body.path, user.id)) return NextResponse.json({ error: "Chemin de stockage non autorisé." }, { status: 403 });

    // An upload can be finalized even when the browser loses the finalize response.
    // Never let the cleanup path delete an object that already backs a Mio document.
    const { data: registeredDocument, error: registrationError } = await db.from("documents")
      .select("id")
      .eq("owner_id", user.id)
      .eq("storage_path", body.path)
      .maybeSingle();
    if (registrationError) return NextResponse.json({ error: "Vérification du document temporaire impossible." }, { status: 503 });
    if (registeredDocument) return NextResponse.json({ error: "Ce fichier est déjà enregistré dans Mio et ne peut pas être nettoyé comme temporaire." }, { status: 409 });

    const { error } = await supabase.storage.from(BUCKET).remove([body.path as string]);
    if (error) return NextResponse.json({ error: "Nettoyage du fichier temporaire impossible." }, { status: 502 });
    return NextResponse.json({ aborted: true });
  }

  if (body.action !== "finalize") return NextResponse.json({ error: "Opération documentaire invalide." }, { status: 400 });
  if (!safeName(body.filename) || !Number.isSafeInteger(body.sizeBytes) || Number(body.sizeBytes) <= 0 || Number(body.sizeBytes) > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Nom ou taille de fichier invalide." }, { status: 400 });
  }
  const filename = body.filename.trim();
  const extension = filename.split(".").pop()?.toLowerCase() ?? "";
  const expectedMime = MIME_BY_EXT[extension];
  if (!expectedMime || body.mimeType !== expectedMime) return NextResponse.json({ error: "Format ou type MIME non autorisé." }, { status: 415 });
  const projectId = body.projectId === null || body.projectId === "" ? null : validId(body.projectId) ? body.projectId : undefined;
  const dossierId = body.dossierId === null || body.dossierId === "" ? null : validId(body.dossierId) ? body.dossierId : undefined;
  if (projectId === undefined || dossierId === undefined || !safeStoragePath(body.path, user.id, projectId)) return NextResponse.json({ error: "Projet, dossier ou chemin invalide." }, { status: 400 });
  if (dossierId && !projectId) return NextResponse.json({ error: "Un projet est requis pour rattacher le dossier." }, { status: 400 });
  const scopeError = await validateScope(db, user.id, projectId, dossierId);
  if (scopeError) return NextResponse.json({ error: scopeError }, { status: 400 });

  const path = body.path as string;

  // Finalize is retried by clients when the original response is lost.
  // Return the existing owner-scoped document instead of creating duplicate sources/documents.
  const { data: existingDocument, error: existingDocumentError } = await db.from("documents")
    .select("id,filename,mime_type,size_bytes,storage_path,project_id,dossier_id,source_id,metadata")
    .eq("owner_id", user.id)
    .eq("storage_path", path)
    .maybeSingle();
  if (existingDocumentError) return NextResponse.json({ error: "Vérification du document existant impossible." }, { status: 503 });
  if (existingDocument) {
    const sameMetadata = existingDocument.filename === filename
      && existingDocument.mime_type === expectedMime
      && Number(existingDocument.size_bytes) === Number(body.sizeBytes)
      && existingDocument.project_id === projectId
      && existingDocument.dossier_id === dossierId;
    if (!sameMetadata) return NextResponse.json({ error: "Ce chemin de stockage est déjà associé à un autre document." }, { status: 409 });
    return NextResponse.json({ document: existingDocument, activityLogged: true, alreadyFinalized: true }, { status: 200 });
  }

  const parts = path.split("/");
  const { data: objects, error: listError } = await supabase.storage.from(BUCKET).list(parts.slice(0, 2).join("/"), { search: parts[2], limit: 100 });
  const object = objects?.find(item => item.name === parts[2]);
  if (listError) return NextResponse.json({ error: "Vérification du fichier téléversé impossible." }, { status: 502 });
  if (!object) return NextResponse.json({ error: "Fichier temporaire introuvable ; le téléversement n'a pas abouti." }, { status: 404 });
  const objectSize = Number(object.metadata?.size ?? 0);
  if (!Number.isFinite(objectSize) || objectSize <= 0 || objectSize !== Number(body.sizeBytes)) return NextResponse.json({ error: "La taille du fichier téléversé ne correspond pas à la déclaration." }, { status: 400 });
  const storedMime = object.metadata?.mimetype;
  if (typeof storedMime === "string" && storedMime !== expectedMime) return NextResponse.json({ error: "Le type MIME du fichier téléversé ne correspond pas à la déclaration." }, { status: 415 });

  const { data: source, error: sourceError } = await db.from("sources").insert({
    owner_id: user.id, project_id: projectId, dossier_id: dossierId,
    source_type: "uploaded_document", title: filename, excerpt: "Document privé importé dans Mio.",
  }).select("id").single();
  if (sourceError || !source) return NextResponse.json({ error: "Création de la source documentaire impossible." }, { status: 503 });

  const { data: document, error: documentError } = await db.from("documents").insert({
    owner_id: user.id, project_id: projectId, dossier_id: dossierId, source_id: source.id,
    storage_path: path, filename, mime_type: expectedMime, size_bytes: Number(body.sizeBytes),
  }).select("id,filename,mime_type,size_bytes,storage_path,project_id,dossier_id,source_id,metadata").single();
  if (documentError || !document) {
    const { error: sourceCleanupError } = await db.from("sources").delete()
      .eq("id", source.id).eq("owner_id", user.id);
    return NextResponse.json({
      error: sourceCleanupError
        ? "Enregistrement du document impossible ; le nettoyage de la source associée a également échoué."
        : "Enregistrement du document impossible. Le fichier reste temporaire et peut être nettoyé.",
      sourceCleanupCompleted: !sourceCleanupError,
      temporaryFileCleanupRequired: true,
    }, { status: 503 });
  }
  const { error: activityError } = await db.from("activity").insert({
    owner_id: user.id, project_id: projectId, entity_type: "document", entity_id: document.id,
    action: "upload", details: { filename, size_bytes: Number(body.sizeBytes), source_id: source.id },
  });
  return NextResponse.json({ document, activityLogged: !activityError }, { status: 201 });
}

export async function GET(request: Request) {
  const context = await getContext();
  if ("error" in context) return context.error;
  const { supabase, user, db } = context;
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return NextResponse.json({ error: "Identifiant de document invalide." }, { status: 400 });
  const { data: document, error } = await db.from("documents").select("id,storage_path,project_id")
    .eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Lecture du document impossible." }, { status: 503 });
  if (!document || !safeStoragePath(document.storage_path, user.id, document.project_id)) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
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
  const { data: document, error } = await db.from("documents").select("id,storage_path,project_id")
    .eq("id", parsed.value.id).eq("owner_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ error: "Lecture du document impossible." }, { status: 503 });
  if (!document) return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  if (!safeStoragePath(document.storage_path, user.id, document.project_id)) return NextResponse.json({ error: "Chemin de stockage non autorisé." }, { status: 403 });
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

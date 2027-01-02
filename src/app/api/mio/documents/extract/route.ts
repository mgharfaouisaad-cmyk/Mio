import { NextResponse } from "next/server";
import { isMioSameOriginMutation, readMioJsonBody } from "@/lib/mio/request-guards.mjs";
import { Buffer } from "node:buffer";
import { OfficeParser } from "officeparser";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "mio-private-documents";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 80_000;
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
};
const ALLOWED_EXTENSIONS = new Set(Object.keys(MIME_BY_EXTENSION));

function normalizeExtractedText(value: string) {
  return value
    .replace(/\u0000/g, "")
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_EXTRACTED_CHARS);
}

function makeChunks(value: string) {
  const paragraphs = value.split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const paragraph of paragraphs) {
    if (paragraph.length > 1800) {
      if (current) { chunks.push(current); current = ""; }
      for (let offset = 0; offset < paragraph.length; offset += 1600) {
        chunks.push(paragraph.slice(offset, offset + 1600));
      }
      continue;
    }
    if (current && current.length + paragraph.length + 2 > 1800) {
      chunks.push(current);
      current = paragraph;
    } else {
      current = current ? current + "\n\n" + paragraph : paragraph;
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 80);
}

export async function POST(request: Request) {
  if (!isMioSameOriginMutation(request)) return NextResponse.json({ error: "Origine de requête non autorisée." }, { status: 403 });

  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Backend GENESIS CORE non configuré." }, { status: 503 });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  const parsedBody = await readMioJsonBody<{ documentId?: unknown; ocr?: unknown }>(request, 4 * 1024);
  if (!parsedBody.ok) return NextResponse.json({ error: parsedBody.error }, { status: parsedBody.status });
  const body = parsedBody.value;
  if (typeof body.documentId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.documentId)) {
    return NextResponse.json({ error: "Identifiant de document invalide." }, { status: 400 });
  }

  const db = supabase.schema("mio");
  const { data: document, error: documentError } = await db.from("documents")
    .select("id,owner_id,project_id,storage_path,filename,mime_type,size_bytes,source_id,metadata")
    .eq("id", body.documentId).eq("owner_id", user.id).maybeSingle();
  if (documentError) return NextResponse.json({ error: "Lecture du document impossible." }, { status: 503 });
  if (!document) return NextResponse.json({ error: "Document introuvable pour ce compte." }, { status: 404 });

  const path = typeof document.storage_path === "string" ? document.storage_path : "";
  const pathParts = path.split("/");
  const expectedFolder = document.project_id || "unassigned";
  if (
    path.length > 512 || path.startsWith("/") || path.includes("..") || pathParts.length !== 3
    || pathParts[0] !== user.id || pathParts[1] !== expectedFolder
    || !/^[0-9a-f-]{36}-[A-Za-z0-9._-]{1,140}$/.test(pathParts[2])
  ) {
    return NextResponse.json({ error: "Chemin de stockage non autorisé." }, { status: 403 });
  }
  const size = Number(document.size_bytes ?? 0);
  if (!Number.isFinite(size) || size <= 0 || size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Taille du document invalide ou supérieure à 10 Mo." }, { status: 413 });
  }
  const extension = String(document.filename ?? "").split(".").pop()?.toLowerCase() ?? "";
  const useOcr = body.ocr === true;
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    return NextResponse.json({ error: "Format non pris en charge pour l'extraction." }, { status: 415 });
  }
  const declaredMime = typeof document.mime_type === "string" ? document.mime_type : "";
  if (declaredMime && declaredMime !== MIME_BY_EXTENSION[extension]) {
    return NextResponse.json({ error: "Le type MIME enregistré ne correspond pas à l'extension du document." }, { status: 415 });
  }
  if (useOcr && extension !== "pdf") {
    return NextResponse.json({ error: "L'OCR à la demande est actuellement réservé aux PDF scannés." }, { status: 415 });
  }

  const { data: blob, error: downloadError } = await supabase.storage.from(BUCKET).download(path);
  if (downloadError || !blob) return NextResponse.json({ error: "Téléchargement privé du document impossible." }, { status: 502 });
  if (blob.size > MAX_FILE_SIZE) return NextResponse.json({ error: "Le fichier stocké dépasse la limite autorisée." }, { status: 413 });
  if (blob.size !== size) return NextResponse.json({ error: "La taille réelle du fichier ne correspond pas à sa fiche documentaire." }, { status: 409 });
  const expectedMime = MIME_BY_EXTENSION[extension];
  if (blob.type && blob.type !== expectedMime) return NextResponse.json({ error: "Le type MIME réel du fichier ne correspond pas à sa fiche documentaire." }, { status: 415 });

  try {
    const bytes = Buffer.from(await blob.arrayBuffer());
    let extracted = "";
    if (extension === "txt") {
      extracted = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    } else {
      const ast = await OfficeParser.parseOffice(bytes, useOcr ? {
        extractAttachments: true,
        ocr: true,
        ocrConfig: { language: "fra+ara+eng", preserveLayout: false, cacheMethod: "none" },
      } : undefined);
      const result = await ast.to("text", {
        includeImages: false,
        textConfig: { preserveLayout: false, renderNotes: true },
      });
      extracted = typeof result.value === "string" ? result.value : "";
    }

    const text = normalizeExtractedText(extracted);
    const chunks = makeChunks(text);
    const previousMetadata = document.metadata && typeof document.metadata === "object" && !Array.isArray(document.metadata)
      ? document.metadata as Record<string, unknown> : {};
    const extraction = {
      status: text ? "completed" : "empty",
      parser: extension === "txt" ? "utf-8" : useOcr ? "officeparser@8.9.1+ocr(fra+ara+eng)" : "officeparser@8.9.1",
      extracted_at: new Date().toISOString(),
      character_count: text.length,
      chunk_count: chunks.length,
      extracted_text: text,
      chunks,
    };
    const { error: updateError } = await db.from("documents")
      .update({ metadata: { ...previousMetadata, extraction } })
      .eq("id", document.id).eq("owner_id", user.id);
    if (updateError) return NextResponse.json({ error: "Texte extrait, mais enregistrement impossible." }, { status: 503 });

    if (document.source_id) {
      const excerpt = text ? text.slice(0, 4000) : "Aucun texte exploitable détecté (document vide ou PDF image nécessitant une OCR).";
      const { error: sourceError } = await db.from("sources").update({ excerpt })
        .eq("id", document.source_id).eq("owner_id", user.id);
      if (sourceError) {
        return NextResponse.json({ error: "Extraction enregistrée ; la mise à jour de la source associée a échoué." }, { status: 207 });
      }
    }

    const { error: activityError } = await db.from("activity").insert({
      owner_id: user.id,
      project_id: document.project_id ?? null,
      entity_type: "document",
      entity_id: document.id,
      action: "extract_text",
      details: { filename: document.filename, status: extraction.status, character_count: text.length, chunk_count: chunks.length, ocr: useOcr },
    });

    return NextResponse.json({
      documentId: document.id,
      status: extraction.status,
      characterCount: text.length,
      chunkCount: chunks.length,
      activityLogged: !activityError,
      message: text ? "Contenu extrait et indexé dans la mémoire documentaire Mio." : "Aucun texte détecté. Un PDF composé d'images nécessite une étape OCR.",
    }, { status: activityError ? 207 : 200 });
  } catch (error) {
    const previousMetadata = document.metadata && typeof document.metadata === "object" && !Array.isArray(document.metadata)
      ? document.metadata as Record<string, unknown> : {};
    const reason = error instanceof Error ? error.message.slice(0, 300) : "Erreur de lecture du document.";
    const { error: failureStateError } = await db.from("documents").update({
      metadata: { ...previousMetadata, extraction: { status: "failed", parser: useOcr ? "officeparser@8.9.1+ocr(fra+ara+eng)" : "officeparser@8.9.1", attempted_at: new Date().toISOString(), error: reason } },
    }).eq("id", document.id).eq("owner_id", user.id);
    if (failureStateError) {
      return NextResponse.json({ error: "Lecture du fichier impossible et état d'échec non enregistré ; rechargez le document avant toute nouvelle tentative." }, { status: 503 });
    }
    return NextResponse.json({ error: "Lecture du fichier impossible : " + reason, failureStatePersisted: true }, { status: 422 });
  }
}

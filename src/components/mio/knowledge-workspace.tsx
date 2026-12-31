"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { isMioDossierLinkAllowed, isMioSourceLinkAllowed } from "@/lib/mio/scope-guards.mjs";
import { ArrowLeft, FileText, FolderOpen, Link2, Plus, Trash2, Upload, Brain, ExternalLink, RefreshCw, Pencil } from "lucide-react";

type Project = { id: string; name: string };
type Dossier = { id: string; title: string; description: string | null; status: string; project_id: string | null; content: Record<string, unknown> };
type Memory = { id: string; title: string; content: string; category: string; confidence: string; status: "active" | "archived" | "superseded"; project_id: string | null; source_id: string | null };
type Source = { id: string; title: string; source_type: string; source_uri: string | null; excerpt: string | null; project_id: string | null; dossier_id: string | null };
type DocumentRow = { id: string; filename: string; mime_type: string | null; size_bytes: number | null; storage_path: string; project_id: string | null; dossier_id: string | null; source_id: string | null; metadata?: { extraction?: { status?: string; character_count?: number; chunk_count?: number; extracted_text?: string } } };
type WorkItem = { id: string; title: string; content: string | null; kind: string; status: string; project_id: string | null; dossier_id: string | null; source_id: string | null; created_at: string; metadata: Record<string, unknown> };
type ActivityRow = { id: number; project_id: string | null; entity_type: string; entity_id: string | null; action: string; details: Record<string, unknown>; created_at: string };
type Tab = "dossiers" | "memories" | "sources" | "documents";

const BUCKET = "mio-private-documents";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  webp: "image/webp", txt: "text/plain",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const DOSSIER_STATUSES = ["open", "in_progress", "blocked", "completed", "archived"];

export default function MioKnowledgeWorkspace() {
  const client = getSupabaseBrowserClient();
  const [userId, setUserId] = useState("");
  const activeUserIdRef = useRef("");
  const loadGenerationRef = useRef(0);
  const [email, setEmail] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [tab, setTab] = useState<Tab>("dossiers");
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [continuityQuery, setContinuityQuery] = useState("");
  const [selectedDossierId, setSelectedDossierId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("decision");
  const [confidence, setConfidence] = useState("confirmed");
  const [memorySourceId, setMemorySourceId] = useState("");
  const [sourceType, setSourceType] = useState("manual");
  const [sourceUri, setSourceUri] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [dossierId, setDossierId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const db = client?.schema("mio");

  const clearPrivateData = useCallback(() => {
    // Invalidate any in-flight request before clearing the previous account's private data.
    loadGenerationRef.current += 1;
    setBusy(false);
    setProjects([]); setProjectId(""); setDossiers([]); setMemories([]);
    setSources([]); setDocuments([]); setWorkItems([]); setActivity([]); setSelectedDossierId("");
  }, []);

  const load = useCallback(async () => {
    if (!client || !userId) return;
    const db = client.schema("mio");
    const generation = ++loadGenerationRef.current;
    setBusy(true); setError("");
    try {
      const [p, d, m, s, f, w, a] = await Promise.all([
        db.from("projects").select("id,name").eq("owner_id", userId).order("created_at"),
        db.from("dossiers").select("id,title,description,status,project_id,content").eq("owner_id", userId).order("updated_at", { ascending: false }),
        db.from("memories").select("id,title,content,category,confidence,status,project_id,source_id").eq("owner_id", userId).order("updated_at", { ascending: false }),
        db.from("sources").select("id,title,source_type,source_uri,excerpt,project_id,dossier_id").eq("owner_id", userId).order("captured_at", { ascending: false }),
        db.from("documents").select("id,filename,mime_type,size_bytes,storage_path,project_id,dossier_id,source_id,metadata").eq("owner_id", userId).order("created_at", { ascending: false }),
        db.from("work_items").select("id,title,content,kind,status,project_id,dossier_id,source_id,created_at,metadata").eq("owner_id", userId).order("created_at", { ascending: false }),
        db.from("activity").select("id,project_id,entity_type,entity_id,action,details,created_at").eq("owner_id", userId).order("created_at", { ascending: false }).limit(40)
      ]);
      if (generation !== loadGenerationRef.current) return;
      for (const result of [p, d, m, s, f, w, a]) if (result.error) throw result.error;
      const nextDossiers = (d.data ?? []) as Dossier[];
      setProjects((p.data ?? []) as Project[]); setDossiers(nextDossiers);
      setMemories((m.data ?? []) as Memory[]); setSources((s.data ?? []) as Source[]);
      setDocuments((f.data ?? []) as DocumentRow[]); setWorkItems((w.data ?? []) as WorkItem[]); setActivity((a.data ?? []) as ActivityRow[]);
      if (!projectId && p.data?.length) setProjectId(p.data[0].id);
      if (selectedDossierId && !nextDossiers.some(row => row.id === selectedDossierId)) setSelectedDossierId("");
      setMessage("Mémoire Mio actualisée.");
    } catch (e) {
      if (generation === loadGenerationRef.current) setError(e instanceof Error ? e.message : "Lecture de la mémoire impossible.");
    } finally {
      if (generation === loadGenerationRef.current) setBusy(false);
    }
  }, [client, userId, projectId, selectedDossierId]);

  useEffect(() => {
    if (!client) { setError("Configuration Supabase absente."); return; }
    let active = true;
    const applySession = (user: { id: string; email?: string } | null) => {
      if (!active) return;
      const nextId = user?.id ?? "";
      if (nextId !== activeUserIdRef.current) clearPrivateData();
      activeUserIdRef.current = nextId;
      setUserId(nextId); setEmail(user?.email ?? "");
      if (!nextId) setError("Connecte-toi depuis Mio Workspace pour ouvrir la mémoire persistante.");
      else setError("");
    };
    void client.auth.getUser().then((result: { data: { user: { id: string; email?: string } | null }; error: unknown }) => {
      if (active) applySession(result.error ? null : result.data.user);
    });
    const { data: listener } = client.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => applySession(session?.user ?? null));
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [client, clearPrivateData]);

  useEffect(() => { if (userId) void load(); }, [userId, load]);

  async function logActivity(entityType: string, entityId: string | null, action: string, details: Record<string, unknown> = {}) {
    if (!db || !userId) return;
    const { error: logError } = await db.from("activity").insert({ owner_id: userId, project_id: projectId || null, entity_type: entityType, entity_id: entityId, action, details });
    if (logError) console.warn("Mio activity log:", logError.message);
  }

  function resetForm() {
    setTitle(""); setDescription(""); setContent(""); setSourceUri(""); setExcerpt("");
    setDossierId(""); setMemorySourceId("");
  }

  async function addDossier() {
    if (!db || !userId || !projectId || !title.trim()) return;
    setBusy(true); setError("");
    try {
      const { data, error: insertError } = await db.from("dossiers").insert({
        owner_id: userId, project_id: projectId, title: title.trim(), description: description.trim() || null
      }).select("id").single();
      if (insertError) throw insertError;
      setSelectedDossierId(data.id);
      await logActivity("dossier", data.id, "create", { title: title.trim() });
      resetForm(); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Création du dossier impossible."); }
    finally { setBusy(false); }
  }

  async function addMemory() {
    if (!db || !userId || !title.trim() || !content.trim()) return;
    const selectedSource = memorySourceId ? sources.find(row => row.id === memorySourceId) : null;
    if (memorySourceId && (!selectedSource || !isMioSourceLinkAllowed(selectedSource.project_id, projectId || null))) {
      setError("La source sélectionnée appartient à un autre périmètre de projet."); return;
    }
    setBusy(true); setError("");
    try {
      const { data, error: insertError } = await db.from("memories").insert({
        owner_id: userId, project_id: projectId || null, source_id: memorySourceId || null,
        title: title.trim(), content: content.trim(), category, confidence,
        verified_at: confidence === "confirmed" ? new Date().toISOString() : null
      }).select("id").single();
      if (insertError) throw insertError;
      await logActivity("memory", data.id, "create", { title: title.trim(), category, source_id: memorySourceId || null });
      resetForm(); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Enregistrement de la mémoire impossible."); }
    finally { setBusy(false); }
  }

  async function supersedeMemory(memory: Memory) {
    if (!db || !userId || memory.status !== "active") return;
    if (!window.confirm("Marquer cette mémoire comme remplacée ? Elle restera consultable dans l’historique.")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await db.from("memories").update({ status: "superseded" }).eq("id", memory.id).eq("owner_id", userId).eq("status", "active");
      if (result.error) throw result.error;
      await logActivity("memory", memory.id, "supersede", { title: memory.title, previous_status: "active" });
      setMessage("Mémoire marquée comme remplacée ; son contenu est conservé dans l’historique.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Impossible de mettre à jour le statut de la mémoire."); }
    finally { setBusy(false); }
  }

  async function addSource() {
    if (!db || !userId || !title.trim()) return;
    const selectedDossier = dossierId ? dossiers.find(row => row.id === dossierId) : null;
    if (dossierId && (!selectedDossier || !isMioDossierLinkAllowed(selectedDossier.project_id, projectId || null))) {
      setError("Le dossier sélectionné doit appartenir au projet actif."); return;
    }
    if (sourceUri.trim() && !/^https?:\/\//i.test(sourceUri.trim())) { setError("L’URL doit commencer par http:// ou https://."); return; }
    setBusy(true); setError("");
    try {
      const { data, error: insertError } = await db.from("sources").insert({
        owner_id: userId, project_id: projectId || null, dossier_id: dossierId || null,
        source_type: sourceType, title: title.trim(), source_uri: sourceUri.trim() || null,
        excerpt: excerpt.trim() || null
      }).select("id").single();
      if (insertError) throw insertError;
      await logActivity("source", data.id, "capture", { title: title.trim() });
      resetForm(); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Enregistrement de la source impossible."); }
    finally { setBusy(false); }
  }

  async function uploadDocument(file?: File) {
    if (!file || !client || !db || !userId) return;
    const selectedDossier = dossierId ? dossiers.find(row => row.id === dossierId) : null;
    if (dossierId && (!selectedDossier || !isMioDossierLinkAllowed(selectedDossier.project_id, projectId || null))) {
      setError("Le dossier sélectionné doit appartenir au projet actif avant l'import du document."); return;
    }
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const expectedMime = MIME_BY_EXT[extension] || "";
    const mime = file.type || expectedMime;
    if (file.size > MAX_FILE_SIZE) { setError("Fichier trop volumineux : limite Mio fixée à 10 Mo."); return; }
    if (!expectedMime || !mime || mime !== expectedMime) {
      setError("Le format du fichier ne correspond pas à son extension. Utilise PDF, PNG, JPEG, WebP, TXT, DOCX, XLSX ou PPTX."); return;
    }
    setBusy(true); setError("");
    const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-140) || "document";
    const path = [userId, projectId || "unassigned", crypto.randomUUID() + "-" + safeName].join("/");
    let sourceId: string | null = null;
    let documentId: string | null = null;
    let uploadedPath = false;
    try {
      const uploaded = await client.storage.from(BUCKET).upload(path, file, { contentType: mime, upsert: false });
      if (uploaded.error) throw uploaded.error;
      uploadedPath = true;
      const source = await db.from("sources").insert({
        owner_id: userId, project_id: projectId || null, dossier_id: dossierId || null,
        source_type: "uploaded_document", title: file.name, excerpt: "Document privé importé dans Mio."
      }).select("id").single();
      if (source.error) throw source.error;
      sourceId = source.data.id;
      const record = await db.from("documents").insert({
        owner_id: userId, project_id: projectId || null, dossier_id: dossierId || null,
        source_id: sourceId, storage_path: path, filename: file.name, mime_type: mime, size_bytes: file.size
      }).select("id").single();
      if (record.error) throw record.error;
      documentId = record.data.id;
      await logActivity("document", documentId, "upload", { filename: file.name, size_bytes: file.size, source_id: sourceId });
      resetForm();
      const extractable = ["pdf", "txt", "docx", "xlsx", "pptx"].includes(extension);
      if (extractable) {
        try {
          const extractionResponse = await fetch("/api/mio/documents/extract", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ documentId: record.data.id }),
          });
          const extractionResult = await extractionResponse.json() as { message?: string; error?: string };
          if (!extractionResponse.ok) throw new Error(extractionResult.error || "Extraction indisponible.");
          setMessage(extractionResult.message || "Document ajouté et analysé par Mio.");
        } catch (extractionError) {
          setMessage("Document privé enregistré. Extraction à relancer : " + (extractionError instanceof Error ? extractionError.message : "erreur inconnue."));
        }
      } else {
        setMessage("Image privée enregistrée. L’OCR des images seules sera ajouté dans une étape dédiée.");
      }
      await load();
    } catch (e) {
      // Keep the Storage object and its DB pointer in sync on every partial failure.
      // A failure after the document row exists must not create a duplicate recovery
      // row or leave a record pointing at an object that cleanup already removed.
      let recoveryRecordSaved = Boolean(documentId);
      if (uploadedPath) {
        const cleanup = await client.storage.from(BUCKET).remove([path]);
        if (cleanup.error) {
          if (!documentId) {
            const recovery = await db.from("documents").insert({
              owner_id: userId, project_id: projectId || null, dossier_id: dossierId || null,
              source_id: sourceId, storage_path: path, filename: file.name, mime_type: mime, size_bytes: file.size,
              metadata: { lifecycle: { status: "cleanup_required", reason: cleanup.error.message.slice(0, 300), recorded_at: new Date().toISOString() } },
            });
            recoveryRecordSaved = !recovery.error;
          }
          setMessage(recoveryRecordSaved
            ? "Import interrompu : le fichier privé est conservé avec sa fiche de récupération. Supprime-le après vérification pour relancer le nettoyage."
            : "Import interrompu : le nettoyage Storage a échoué et la fiche de récupération n’a pas pu être créée. Le chemin du fichier doit être récupéré dans les journaux techniques.");
        } else if (documentId) {
          const recordCleanup = await db.from("documents").delete().eq("id", documentId).eq("owner_id", userId);
          if (recordCleanup.error) {
            recoveryRecordSaved = true;
            await db.from("documents").update({
              metadata: { lifecycle: { status: "storage_removed_record_cleanup_required", reason: recordCleanup.error.message.slice(0, 300), recorded_at: new Date().toISOString() } },
            }).eq("id", documentId).eq("owner_id", userId);
            setMessage("Fichier Storage supprimé, mais sa fiche reste présente pour terminer le nettoyage de la base. Relance la suppression après vérification.");
          } else {
            recoveryRecordSaved = false;
          }
        }
      }
      if (sourceId && !recoveryRecordSaved) {
        const sourceCleanup = await db.from("sources").delete().eq("id", sourceId).eq("owner_id", userId);
        if (sourceCleanup.error) {
          setMessage("La source créée pendant l’import n’a pas pu être nettoyée automatiquement : " + sourceCleanup.error.message);
        }
      }
      if (recoveryRecordSaved) await load();
      setError(e instanceof Error ? e.message : "Téléversement impossible.");
    } finally { setBusy(false); }
  }

  async function extractDocument(file: DocumentRow, useOcr = false) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/mio/documents/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: file.id, ocr: useOcr }),
      });
      const result = await response.json() as { message?: string; error?: string; characterCount?: number };
      if (!response.ok) throw new Error(result.error || "Extraction du document impossible.");
      setMessage(result.message || "Contenu du document traité.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Extraction du document impossible.");
    } finally { setBusy(false); }
  }

  async function openDocument(file: DocumentRow) {
    if (!client) return;
    const { data, error: signedError } = await client.storage.from(BUCKET).createSignedUrl(file.storage_path, 60);
    if (signedError) { setError(signedError.message); return; }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function removeRecord(type: Tab, id: string) {
    if (!db || !client || !userId || !confirm("Supprimer définitivement cet élément ?")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      if (type === "documents") {
        const file = documents.find(row => row.id === id);
        // Remove the private object first. If Storage refuses, keep its DB record
        // so the exact storage_path remains available for a safe retry.
        if (file) {
          const removed = await client.storage.from(BUCKET).remove([file.storage_path]);
          if (removed.error) throw new Error("Fichier non supprimé dans Storage ; sa fiche est conservée pour permettre une nouvelle tentative. " + removed.error.message);
        }
        const result = await db.from("documents").delete().eq("id", id).eq("owner_id", userId);
        if (result.error) {
          if (file) setMessage("Fichier Storage supprimé, mais sa fiche reste présente. Relance la suppression pour terminer le nettoyage.");
          throw result.error;
        }
      } else if (type === "dossiers") {
        const result = await db.from("dossiers").delete().eq("id", id).eq("owner_id", userId);
        if (result.error) throw result.error;
        if (selectedDossierId === id) setSelectedDossierId("");
      } else if (type === "memories") {
        const result = await db.from("memories").delete().eq("id", id).eq("owner_id", userId);
        if (result.error) throw result.error;
      } else {
        const result = await db.from("sources").delete().eq("id", id).eq("owner_id", userId);
        if (result.error) throw result.error;
      }
      await logActivity(type === "dossiers" ? "dossier" : type === "memories" ? "memory" : type === "sources" ? "source" : "document", id, "delete");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Suppression impossible."); }
    finally { setBusy(false); }
  }

  async function editRecord(type: "dossiers" | "memories" | "sources", row: Dossier | Memory | Source) {
    if (!db || !userId) return;
    const nextTitle = window.prompt("Titre", row.title);
    if (nextTitle === null) return;
    if (!nextTitle.trim() || nextTitle.trim().length > 250) { setError("Le titre doit contenir entre 1 et 250 caractères."); return; }
    setBusy(true); setError("");
    try {
      let values: Record<string, unknown> = { title: nextTitle.trim() };
      if (type === "dossiers") {
        const dossier = row as Dossier;
        const nextDescription = window.prompt("Description", dossier.description ?? "");
        if (nextDescription === null) return;
        const nextStatus = window.prompt("Statut : open, in_progress, blocked, completed, archived", dossier.status);
        if (nextStatus === null) return;
        if (!DOSSIER_STATUSES.includes(nextStatus)) throw new Error("Statut de dossier invalide.");
        values = { ...values, description: nextDescription.trim() || null, status: nextStatus };
      } else if (type === "memories") {
        const memory = row as Memory;
        const nextContent = window.prompt("Contenu de la mémoire", memory.content);
        if (nextContent === null) return;
        if (!nextContent.trim()) throw new Error("Le contenu de la mémoire ne peut pas être vide.");
        const nextConfidence = window.prompt("Niveau : confirmed, probable, unverified ou assumption", memory.confidence);
        if (nextConfidence === null) return;
        if (!["confirmed", "probable", "unverified", "assumption"].includes(nextConfidence)) throw new Error("Niveau de confiance invalide.");
        values = { ...values, content: nextContent.trim(), confidence: nextConfidence, verified_at: nextConfidence === "confirmed" ? new Date().toISOString() : null };
      } else {
        const source = row as Source;
        const nextUri = window.prompt("URL (facultative)", source.source_uri ?? "");
        if (nextUri === null) return;
        if (nextUri.trim() && !/^https?:\/\//i.test(nextUri.trim())) throw new Error("L’URL doit commencer par http:// ou https://.");
        const nextExcerpt = window.prompt("Extrait / référence", source.excerpt ?? "");
        if (nextExcerpt === null) return;
        values = { ...values, source_uri: nextUri.trim() || null, excerpt: nextExcerpt.trim() || null };
      }
      const result = await db.from(type).update(values).eq("id", row.id).eq("owner_id", userId);
      if (result.error) throw result.error;
      await logActivity(type === "dossiers" ? "dossier" : type === "memories" ? "memory" : "source", row.id, "update", { title: nextTitle.trim() });
      setMessage("Modification enregistrée."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Modification impossible."); }
    finally { setBusy(false); }
  }

  async function openSource(source: Source) {
    if (source.source_uri) window.open(source.source_uri, "_blank", "noopener,noreferrer");
    else setMessage("Cette source ne contient pas d’URL externe ; consulte son extrait enregistré.");
  }

  const selectedProject = projects.find(row => row.id === projectId);
  const selectedDossier = dossiers.find(row => row.id === selectedDossierId);
  const dossierWorkItems = workItems.filter(row => row.dossier_id === selectedDossierId);
  const dossierMemories = memories.filter(row => row.project_id === selectedDossier?.project_id && row.source_id !== null && sources.some(source => source.id === row.source_id && source.dossier_id === selectedDossierId));
  const dossierDecisions = dossierWorkItems.filter(row => row.kind === "decision");
  const currentDossierDecisions = dossierDecisions.filter(row => row.metadata?.decisionStatus !== "superseded");
  const replacedDossierDecisions = dossierDecisions.filter(row => row.metadata?.decisionStatus === "superseded");
  const openDossierTasks = dossierWorkItems.filter(row => row.kind === "task" && !["completed", "done", "archived"].includes(row.status));
  const dossierActivity = activity.filter(row => row.project_id === selectedDossier?.project_id).slice(0, 8);
  const dossierSources = sources.filter(row => row.dossier_id === selectedDossierId);
  const dossierDocuments = documents.filter(row => row.dossier_id === selectedDossierId);
  const visibleDossiers = dossiers.filter(row => !projectId || row.project_id === projectId);
  // Relation pickers are stricter than cross-project browsing: unscoped records may
  // only link to unscoped sources, and dossiers must belong to the selected project.
  const linkableDossiers = dossiers.filter(row => isMioDossierLinkAllowed(row.project_id, projectId || null));
  const linkableSources = sources.filter(row => isMioSourceLinkAllowed(row.project_id, projectId || null));
  const visibleMemories = memories.filter(row => !projectId || row.project_id === projectId || row.project_id === null);
  const visibleSources = sources.filter(row => !projectId || row.project_id === projectId || row.project_id === null);
  const visibleDocuments = documents.filter(row => !projectId || row.project_id === projectId || row.project_id === null);
  const tabs: { id: Tab; label: string; icon: typeof FolderOpen }[] = [
    { id: "dossiers", label: "Dossiers", icon: FolderOpen }, { id: "memories", label: "Mémoires", icon: Brain },
    { id: "sources", label: "Sources", icon: Link2 }, { id: "documents", label: "Documents", icon: FileText }
  ];

  return <main style={{ minHeight: "100vh", background: "#f5f7fb", color: "#172033", padding: "28px 18px", fontFamily: "Inter,system-ui,sans-serif" }}>
    <div style={{ maxWidth: 1120, margin: "0 auto" }}>
      <a href="/mio" style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "#52627b", textDecoration: "none", fontSize: 14, marginBottom: 22 }}><ArrowLeft size={16}/> Retour à Mio Workspace</a>
      <header style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "center", flexWrap: "wrap", marginBottom: 24 }}>
        <div><div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".13em", color: "#687895" }}>MIO · MÉMOIRE PERSISTANTE</div><h1 style={{ fontSize: 30, margin: "8px 0 5px" }}>Dossiers & connaissances</h1><p style={{ margin: 0, color: "#687895" }}>{email || "Session Mio"} · données privées par compte</p></div>
        <button onClick={() => void load()} disabled={busy || !userId} style={btn}><RefreshCw size={15}/> Actualiser</button>
      </header>
      {!userId ? <section style={panel}><strong>Connexion requise</strong><p>{error || "Vérification de la session…"}</p><a href="/mio">Ouvrir Mio Workspace</a></section> : <>
        <section style={{ ...panel, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginBottom: 18 }}>
          <label style={{ fontWeight: 700, fontSize: 13 }}>Projet</label><select value={projectId} onChange={e => { setProjectId(e.target.value); setSelectedDossierId(""); setDossierId(""); setMemorySourceId(""); }} style={{ ...field, maxWidth: 360 }}><option value="">Tous les projets</option>{projects.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select>
          <span style={{ fontSize: 13, color: "#687895" }}>{selectedProject?.name || "Vue transversale"}</span>
        </section>
        <nav style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>{tabs.map(item => <button key={item.id} onClick={() => { setTab(item.id); resetForm(); }} style={{ ...btn, background: tab === item.id ? "#172f55" : "white", color: tab === item.id ? "white" : "#33415b", borderColor: tab === item.id ? "#172f55" : "#dce3ed" }}><item.icon size={15}/>{item.label}</button>)}</nav>
        {tab === "dossiers" && selectedDossier && <section style={{ ...panel, marginBottom: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
            <div><div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".1em", color: "#687895" }}>DOSSIER CLOUD · DONNÉES REÇUES DE SUPABASE</div><h2 style={{ fontSize: 20, margin: "7px 0" }}>{selectedDossier.title}</h2><p style={{ margin: 0, color: "#687895" }}>{selectedDossier.description || "Aucune description enregistrée"} · {selectedDossier.status}</p></div>
            <div style={{ display: "flex", gap: 8 }}><button onClick={() => void editRecord("dossiers", selectedDossier)} style={btn}><Pencil size={14}/> Modifier</button><button onClick={() => setSelectedDossierId("")} style={btn}>Fermer</button></div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 10, marginTop: 16 }}>
            <div><strong>{openDossierTasks.length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Tâches ouvertes</div></div>
            <div><strong>{currentDossierDecisions.length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Décisions en vigueur</div></div>
            <div><strong>{replacedDossierDecisions.length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Décisions remplacées</div></div>
            <div><strong>{dossierMemories.length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Mémoires liées au dossier</div></div>
            <div><strong>{dossierSources.length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Sources liées</div></div>
            <div><strong>{dossierDocuments.length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Documents liés</div></div>
          </div>
          {openDossierTasks.length > 0 && <div style={{ marginTop: 14 }}><strong>Prochaines tâches à reprendre</strong>{openDossierTasks.slice(0, 8).map(row => <div key={row.id} style={{ padding: "9px 0", borderBottom: "1px solid #edf0f5" }}><strong>{row.title}</strong><p style={{ margin: "4px 0", fontSize: 13, color: "#687895" }}>{row.content || "Sans détail"} · {row.status}</p></div>)}</div>}
          {dossierDecisions.length > 0 && <div style={{ marginTop: 14 }}><strong>Décisions du dossier</strong>{dossierDecisions.slice(0, 12).map(row => <div key={row.id} style={{ padding: "9px 0", borderBottom: "1px solid #edf0f5" }}><strong>{row.title}</strong><p style={{ margin: "4px 0", fontSize: 13, color: "#687895" }}>{row.content || "Sans détail"} · {row.metadata?.decisionStatus === "superseded" ? "Remplacée" : "En vigueur"}</p></div>)}</div>}
          {dossierMemories.length > 0 && <div style={{ marginTop: 14 }}><strong>Mémoires explicitement liées</strong>{dossierMemories.slice(0, 8).map(row => <div key={row.id} style={{ padding: "8px 0", borderBottom: "1px solid #edf0f5" }}><strong>{row.title}</strong><p style={{ margin: "4px 0", fontSize: 13, color: "#687895" }}>{row.content} · {row.confidence}</p></div>)}</div>}
          {dossierActivity.length > 0 && <div style={{ marginTop: 14 }}><strong>Historique récent du projet</strong>{dossierActivity.map(row => <div key={row.id} style={{ padding: "7px 0", fontSize: 12, borderBottom: "1px solid #edf0f5" }}>{String(row.details?.title || row.details?.filename || row.entity_type)} · {row.action} · {new Date(row.created_at).toLocaleString("fr-FR")}</div>)}</div>}
          {dossierSources.length > 0 && <div style={{ marginTop: 14 }}><strong>Sources</strong>{dossierSources.map(row => <div key={row.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "7px 0" }}><span>{row.title} · {row.source_type}</span><button onClick={() => void openSource(row)} style={btn}><ExternalLink size={13}/> Ouvrir</button></div>)}</div>}
          {dossierDocuments.length > 0 && <div style={{ marginTop: 14 }}><strong>Documents</strong>{dossierDocuments.map(row => <div key={row.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "7px 0" }}><span>{row.filename}</span><button onClick={() => void openDocument(row)} style={btn}><ExternalLink size={13}/> Ouvrir</button></div>)}</div>}
        </section>}
        <section style={{ ...panel, marginBottom: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <div><div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".1em", color: "#687895" }}>GENESIS CORE · CONTINUITÉ</div><h2 style={{ fontSize: 18, margin: "6px 0" }}>Retrouver le fil du travail</h2><p style={{ margin: 0, color: "#687895", fontSize: 13 }}>Recherche transversale dans les dossiers, mémoires, sources, documents et tâches de ce compte.</p></div>
            <input value={continuityQuery} onChange={e => setContinuityQuery(e.target.value)} placeholder="Rechercher une décision, un projet, un document…" aria-label="Recherche dans la mémoire Mio" style={{ ...field, maxWidth: 390, margin: 0 }} />
          </div>
          {continuityQuery.trim() ? (() => {
            const q = continuityQuery.trim().toLocaleLowerCase();
            const matches = [
              ...dossiers.filter(x => [x.title, x.description || "", JSON.stringify(x.content || {})].join(" ").toLocaleLowerCase().includes(q)).map(x => ({ type: "Dossier", title: x.title, detail: x.description || x.status, action: () => { setTab("dossiers"); setSelectedDossierId(x.id); setProjectId(x.project_id || ""); } })),
              ...memories.filter(x => [x.title, x.content, x.category].join(" ").toLocaleLowerCase().includes(q)).map(x => ({ type: "Mémoire", title: x.title, detail: x.content, action: () => setTab("memories") })),
              ...sources.filter(x => [x.title, x.excerpt || "", x.source_uri || ""].join(" ").toLocaleLowerCase().includes(q)).map(x => ({ type: "Source", title: x.title, detail: x.excerpt || x.source_uri || x.source_type, action: () => setTab("sources") })),
              ...documents.filter(x => [x.filename, x.metadata?.extraction?.extracted_text || ""].join(" ").toLocaleLowerCase().includes(q)).map(x => {
                const extracted = x.metadata?.extraction?.extracted_text || "";
                const matchAt = extracted.toLocaleLowerCase().indexOf(q);
                const excerpt = matchAt >= 0 ? extracted.slice(Math.max(0, matchAt - 100), matchAt + q.length + 180) : "";
                return { type: "Document", title: x.filename, detail: excerpt || x.mime_type || "Fichier privé", action: () => setTab("documents") };
              }),
              ...workItems.filter(x => [x.title, x.content || "", x.kind, x.status, String(x.metadata?.decisionStatus || ""), String(x.metadata?.confidence || "")].join(" ").toLocaleLowerCase().includes(q)).map(x => ({ type: x.kind === "decision" ? "Décision" : x.kind === "task" ? "Tâche" : "Travail", title: x.title, detail: [x.content || x.status, x.metadata?.decisionStatus === "superseded" ? "remplacée" : x.kind === "decision" ? "en vigueur" : "", x.metadata?.confidence ? String(x.metadata.confidence) : ""].filter(Boolean).join(" · "), action: () => { setTab("dossiers"); if (x.dossier_id) setSelectedDossierId(x.dossier_id); } })),
              ...activity.filter(x => [x.action, x.entity_type, JSON.stringify(x.details || {})].join(" ").toLocaleLowerCase().includes(q)).map(x => ({ type: "Historique", title: String(x.details?.title || x.details?.filename || x.entity_type), detail: x.action + " · " + new Date(x.created_at).toLocaleString("fr-FR"), action: () => { setTab("dossiers"); if (x.project_id) setProjectId(x.project_id); } }))
            ];
            return <div style={{ marginTop: 15 }}><strong style={{ fontSize: 13 }}>{matches.length} résultat(s)</strong>{matches.length ? matches.slice(0, 20).map((x, i) => <button key={x.type + x.title + i} onClick={x.action} style={{ display: "flex", width: "100%", textAlign: "left", justifyContent: "space-between", gap: 12, padding: "10px 0", border: 0, borderBottom: "1px solid #edf0f5", background: "transparent", cursor: "pointer", color: "#172033" }}><span><strong>{x.title}</strong><small style={{ display: "block", color: "#687895", marginTop: 3 }}>{x.detail}</small></span><small style={{ color: "#52627b", whiteSpace: "nowrap" }}>{x.type} →</small></button>) : <p style={{ color: "#687895", fontSize: 13 }}>Aucun résultat. Essaie un autre mot-clé.</p>}</div>;
          })() : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(110px,1fr))", gap: 10, marginTop: 16 }}>
            <div><strong>{dossiers.length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Dossiers</div></div><div><strong>{memories.filter(x => x.status === "active").length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Mémoires actives</div></div><div><strong>{sources.length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Sources</div></div><div><strong>{documents.length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Documents</div></div><div><strong>{workItems.filter(x => !["completed", "done", "archived"].includes(x.status)).length}</strong><div style={{ fontSize: 12, color: "#687895" }}>Travaux ouverts</div></div>
          </div>}
          {!continuityQuery.trim() && <div style={{ marginTop: 16 }}><strong style={{ fontSize: 13 }}>Dernières activités</strong>{activity.slice(0, 6).map(row => <div key={row.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid #edf0f5", fontSize: 12 }}><span>{String(row.details?.title || row.details?.filename || row.entity_type)} · {row.action}</span><span style={{ color: "#7b879a", whiteSpace: "nowrap" }}>{new Date(row.created_at).toLocaleString("fr-FR")}</span></div>)}{!activity.length && <p style={{ color: "#7b879a", fontSize: 12 }}>Aucune activité enregistrée pour le moment.</p>}</div>}
        </section>
        {error && <div role="alert" style={{ ...panel, borderColor: "#f1b7b7", color: "#9b2525", marginBottom: 14 }}>{error}</div>}
        {message && <p role="status" style={{ color: "#496b55", fontSize: 13 }}>{message}</p>}
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))", gap: 16, alignItems: "start" }}>
          <div style={panel}>
            <h2 style={{ fontSize: 17, margin: "0 0 15px" }}>{tab === "dossiers" ? "Nouveau dossier" : tab === "memories" ? "Nouvelle mémoire" : tab === "sources" ? "Enregistrer une source" : "Ajouter un document"}</h2>
            {tab !== "documents" && <><label style={label}>Titre</label><input value={title} onChange={e => setTitle(e.target.value)} placeholder="Titre clair" style={field}/></>}
            {tab === "dossiers" && <><label style={label}>Description</label><textarea value={description} onChange={e => setDescription(e.target.value)} rows={4} style={field} placeholder="Objectif, périmètre et contexte…"/><button disabled={busy || !title.trim() || !projectId} onClick={() => void addDossier()} style={primary}><Plus size={15}/> Créer le dossier</button></>}
            {tab === "memories" && <><label style={label}>Contenu</label><textarea value={content} onChange={e => setContent(e.target.value)} rows={5} style={field} placeholder="Information durable à conserver…"/><label style={label}>Catégorie</label><select value={category} onChange={e => setCategory(e.target.value)} style={field}><option value="decision">Décision</option><option value="preference">Préférence</option><option value="constraint">Contrainte</option><option value="fact">Fait vérifié</option><option value="process">Méthode</option><option value="general">Général</option></select><label style={label}>Confiance</label><select value={confidence} onChange={e => setConfidence(e.target.value)} style={field}><option value="confirmed">Confirmé</option><option value="probable">Probable</option><option value="unverified">Non vérifié</option><option value="assumption">Hypothèse</option></select><label style={label}>Source liée (facultatif)</label><select value={memorySourceId} onChange={e => setMemorySourceId(e.target.value)} style={field}><option value="">Aucune source</option>{linkableSources.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select><button disabled={busy || !title.trim() || !content.trim()} onClick={() => void addMemory()} style={primary}><Plus size={15}/> Enregistrer la mémoire</button></>}
            {tab === "sources" && <><label style={label}>Type</label><select value={sourceType} onChange={e => setSourceType(e.target.value)} style={field}><option value="manual">Note manuelle</option><option value="chatgpt_conversation">Conversation ChatGPT</option><option value="uploaded_document">Document importé</option><option value="url">Page web</option><option value="other">Autre</option></select><label style={label}>URL (facultative)</label><input value={sourceUri} onChange={e => setSourceUri(e.target.value)} style={field} placeholder="https://…"/><label style={label}>Extrait / référence</label><textarea value={excerpt} onChange={e => setExcerpt(e.target.value)} rows={3} style={field}/><label style={label}>Dossier lié</label><select value={dossierId} onChange={e => setDossierId(e.target.value)} style={field}><option value="">Aucun</option>{linkableDossiers.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select><button disabled={busy || !title.trim()} onClick={() => void addSource()} style={primary}><Plus size={15}/> Enregistrer la source</button></>}
            {tab === "documents" && <><p style={{ fontSize: 13, color: "#687895", lineHeight: 1.5 }}>Stockage privé. PDF, images, TXT, DOCX, XLSX, PPTX · limite 10 Mo par fichier.</p><label style={label}>Dossier lié (facultatif)</label><select value={dossierId} onChange={e => setDossierId(e.target.value)} style={field}><option value="">Aucun</option>{visibleDossiers.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select><label style={{ ...btn, display: "flex", justifyContent: "center", cursor: "pointer", marginTop: 12 }}><Upload size={16}/> Choisir un fichier<input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx,.xlsx,.pptx" hidden onChange={e => { void uploadDocument(e.target.files?.[0]); e.currentTarget.value = ""; }}/></label></>}
          </div>
          <div style={panel}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14 }}><h2 style={{ fontSize: 17, margin: 0 }}>{tabs.find(item => item.id === tab)?.label} enregistrés</h2><span style={{ fontSize: 12, color: "#687895" }}>{tab === "dossiers" ? visibleDossiers.length : tab === "memories" ? visibleMemories.length : tab === "sources" ? visibleSources.length : visibleDocuments.length} élément(s)</span></div>
            <div style={{ display: "grid", gap: 10 }}>
              {tab === "dossiers" && visibleDossiers.map(row => <article key={row.id} style={item}><div><strong>{row.title}</strong><p>{row.description || "Aucune description"}</p><small>{row.status}</small><div style={{ display: "flex", gap: 7, marginTop: 7 }}><button onClick={() => setSelectedDossierId(row.id)} style={btn}>Ouvrir</button><button onClick={() => void editRecord("dossiers", row)} style={btn}><Pencil size={13}/> Modifier</button></div></div><button aria-label="Supprimer le dossier" onClick={() => void removeRecord(tab, row.id)} style={iconBtn}><Trash2 size={15}/></button></article>)}
              {tab === "memories" && visibleMemories.map(row => <article key={row.id} style={item}><div><strong>{row.title}</strong><p>{row.content}</p><small>{row.category} · {row.confidence} · {row.status === "superseded" ? "remplacée" : row.status === "archived" ? "archivée" : "active"}{row.source_id ? " · Source liée : " + (sources.find(source => source.id === row.source_id)?.title ?? "source") : ""}</small><div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 7 }}><button onClick={() => void editRecord("memories", row)} style={btn}><Pencil size={13}/> Modifier</button>{row.status === "active" && <button disabled={busy} onClick={() => void supersedeMemory(row)} style={btn}>Marquer remplacée</button>}</div></div><button aria-label="Supprimer la mémoire" onClick={() => void removeRecord(tab, row.id)} style={iconBtn}><Trash2 size={15}/></button></article>)}
              {tab === "sources" && visibleSources.map(row => <article key={row.id} style={item}><div><strong>{row.title}</strong><p>{row.excerpt || row.source_uri || "Source sans extrait"}</p><small>{row.source_type}{row.source_uri ? " · " + row.source_uri : ""}</small><div style={{ display: "flex", gap: 7, marginTop: 7 }}><button onClick={() => void openSource(row)} style={btn}><ExternalLink size={13}/> Ouvrir</button><button onClick={() => void editRecord("sources", row)} style={btn}><Pencil size={13}/> Modifier</button></div></div><button aria-label="Supprimer la source" onClick={() => void removeRecord(tab, row.id)} style={iconBtn}><Trash2 size={15}/></button></article>)}
              {tab === "documents" && visibleDocuments.map(row => {
                const extraction = row.metadata?.extraction;
                const extension = row.filename.split(".").pop()?.toLowerCase() ?? "";
                const extractable = ["pdf", "txt", "docx", "xlsx", "pptx"].includes(extension);
                return <article key={row.id} style={item}><div><strong>{row.filename}</strong><p>{row.mime_type || "Type inconnu"} · {row.size_bytes ? (row.size_bytes / 1024 / 1024).toFixed(2) + " Mo" : "Taille inconnue"}</p><small>{extraction?.status === "completed" ? "Texte extrait · " + (extraction.character_count ?? 0).toLocaleString("fr-FR") + " caractères" : extraction?.status === "empty" ? "Aucun texte détecté" : extraction?.status === "failed" ? "Extraction en échec" : extractable ? "Contenu à extraire" : "Image — OCR non disponible"}</small><div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 7 }}><button onClick={() => void openDocument(row)} style={btn}><ExternalLink size={14}/> Ouvrir (lien privé 60 s)</button>{extractable && <button disabled={busy} onClick={() => void extractDocument(row)} style={btn}><RefreshCw size={13}/> {extraction?.status === "completed" ? "Réextraire" : "Extraire le texte"}</button>}{extension === "pdf" && (extraction?.status === "empty" || extraction?.status === "failed") && <button disabled={busy} onClick={() => void extractDocument(row, true)} style={btn}><Brain size={13}/> Lancer l’OCR (FR/AR/EN)</button>}</div>{typeof extraction?.extracted_text === "string" && extraction.extracted_text.length > 0 && <details style={{ marginTop: 9, maxWidth: 560 }}><summary style={{ cursor: "pointer", color: "#53627a", fontSize: 12, fontWeight: 650 }}>Aperçu du texte extrait</summary><p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 220, overflow: "auto", padding: 10, background: "#f7f9fc", borderRadius: 8, color: "#46536a", fontSize: 12, lineHeight: 1.5 }}>{extraction.extracted_text.slice(0, 1600)}{extraction.extracted_text.length > 1600 ? "…" : ""}</p></details>}</div><button aria-label="Supprimer le document" onClick={() => void removeRecord(tab, row.id)} style={iconBtn}><Trash2 size={15}/></button></article>;
              })}
              {((tab === "dossiers" && !visibleDossiers.length) || (tab === "memories" && !visibleMemories.length) || (tab === "sources" && !visibleSources.length) || (tab === "documents" && !visibleDocuments.length)) && <p style={{ color: "#7b879a", fontSize: 14 }}>Aucun élément enregistré dans cette vue.</p>}
            </div>
          </div>
        </section>
      </>}
    </div>
  </main>;
}

const panel: React.CSSProperties = { background: "white", border: "1px solid #e0e6ef", borderRadius: 16, padding: 18, boxShadow: "0 3px 12px rgba(20,40,70,.04)" };
const field: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "10px 12px", border: "1px solid #d7dfeb", borderRadius: 9, margin: "6px 0 12px", font: "inherit", fontSize: 14, background: "white" };
const label: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 700, color: "#53627a", marginTop: 10 };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, padding: "9px 12px", border: "1px solid #d7dfeb", borderRadius: 9, background: "white", color: "#33415b", fontWeight: 650, fontSize: 13, cursor: "pointer" };
const primary: React.CSSProperties = { ...btn, background: "#172f55", borderColor: "#172f55", color: "white", marginTop: 8 };
const item: React.CSSProperties = { display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", padding: "12px 0", borderBottom: "1px solid #edf0f5" };
const iconBtn: React.CSSProperties = { border: 0, background: "#fff2f2", color: "#a33b3b", borderRadius: 8, padding: 8, cursor: "pointer" };

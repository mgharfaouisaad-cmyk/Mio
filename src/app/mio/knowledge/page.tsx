"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { ArrowLeft, FileText, FolderOpen, Link2, Plus, Trash2, Upload, Brain, ExternalLink, RefreshCw } from "lucide-react";

type Project = { id: string; name: string };
type Dossier = { id: string; title: string; description: string | null; status: string; project_id: string | null; content: Record<string, unknown> };
type Memory = { id: string; title: string; content: string; category: string; confidence: string; project_id: string | null };
type Source = { id: string; title: string; source_type: string; source_uri: string | null; excerpt: string | null; project_id: string | null; dossier_id: string | null };
type DocumentRow = { id: string; filename: string; mime_type: string | null; size_bytes: number | null; storage_path: string; project_id: string | null; dossier_id: string | null };
type WorkItem = { id: string; title: string; content: string | null; kind: string; status: string; project_id: string | null; dossier_id: string | null; source_id: string | null; created_at: string };
type Tab = "dossiers" | "memories" | "sources" | "documents";
const BUCKET = "mio-private-documents";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.presentationml.presentation"]);

export default function MioKnowledgePage() {
  const [userId, setUserId] = useState("");
  const [email, setEmail] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [tab, setTab] = useState<Tab>("dossiers");
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [workItems, setWorkItems] = useState<WorkItem[]>([]);
  const [selectedDossierId, setSelectedDossierId] = useState("");
  const [memories, setMemories] = useState<Memory[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("decision");
  const [confidence, setConfidence] = useState("confirmed");
  const [sourceType, setSourceType] = useState("manual");
  const [sourceUri, setSourceUri] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [dossierId, setDossierId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const client = getSupabaseBrowserClient();
  const db = client?.schema("mio");

  const load = useCallback(async () => {
    const db = client?.schema("mio");
    if (!client || !db || !userId) return;
    setBusy(true); setError("");
    try {
      const [p, d, m, s, f, w] = await Promise.all([
        db.from("projects").select("id,name").order("created_at", { ascending: true }),
        db.from("dossiers").select("id,title,description,status,project_id,content").order("updated_at", { ascending: false }),
        db.from("memories").select("id,title,content,category,confidence,project_id").eq("status", "active").order("updated_at", { ascending: false }),
        db.from("sources").select("id,title,source_type,source_uri,excerpt,project_id,dossier_id").order("captured_at", { ascending: false }),
        db.from("documents").select("id,filename,mime_type,size_bytes,storage_path,project_id,dossier_id").order("created_at", { ascending: false }),
        db.from("work_items").select("id,title,content,kind,status,project_id,dossier_id,source_id,created_at").order("created_at", { ascending: false })
      ]);
      for (const result of [p,d,m,s,f,w]) if (result.error) throw result.error;
      setProjects((p.data ?? []) as Project[]);
      setDossiers((d.data ?? []) as Dossier[]);
      setMemories((m.data ?? []) as Memory[]);
      setSources((s.data ?? []) as Source[]);
      setDocuments((f.data ?? []) as DocumentRow[]);
      setWorkItems((w.data ?? []) as WorkItem[]);
      if (!selectedDossierId && d.data?.length) setSelectedDossierId(d.data[0].id);
      if (!projectId && p.data?.length) setProjectId(p.data[0].id);
      setMessage("Mémoire Mio actualisée.");
    } catch (e) { setError(e instanceof Error ? e.message : "Lecture de la mémoire impossible."); }
    finally { setBusy(false); }
  }, [client, userId, projectId, selectedDossierId]);

  useEffect(() => {
    if (!client) { setError("Configuration Supabase absente."); return; }
    client.auth.getUser().then((result: { data: { user: { id: string; email?: string } | null }; error: unknown }) => {
      const { data, error } = result;
      if (error || !data.user) { setError("Connecte-toi depuis Mio Workspace pour ouvrir la mémoire persistante."); return; }
      setUserId(data.user.id); setEmail(data.user.email ?? "");
    });
  }, [client]);

  useEffect(() => { if (userId) void load(); }, [userId, load]);

  async function logActivity(entityType: string, entityId: string | null, action: string, details: Record<string, unknown> = {}) {
    if (!db || !userId) return;
    const { error } = await db.from("activity").insert({ owner_id: userId, project_id: projectId || null, entity_type: entityType, entity_id: entityId, action, details });
    if (error) console.warn("Mio activity log:", error.message);
  }

  function resetForm() { setTitle(""); setDescription(""); setContent(""); setSourceUri(""); setExcerpt(""); setDossierId(""); }

  async function addDossier() {
    if (!db || !userId || !projectId || !title.trim()) return;
    setBusy(true); setError("");
    const { data, error } = await db.from("dossiers").insert({ owner_id: userId, project_id: projectId, title: title.trim(), description: description.trim() || null }).select("id").single();
    if (error) setError(error.message); else { setSelectedDossierId(data.id); await logActivity("dossier", data.id, "create", { title: title.trim() }); resetForm(); await load(); }
    setBusy(false);
  }

  async function addMemory() {
    if (!db || !userId || !title.trim() || !content.trim()) return;
    setBusy(true); setError("");
    const { data, error } = await db.from("memories").insert({ owner_id: userId, project_id: projectId || null, source_id: null, title: title.trim(), content: content.trim(), category, confidence, verified_at: confidence === "confirmed" ? new Date().toISOString() : null }).select("id").single();
    if (error) setError(error.message); else { await logActivity("memory", data.id, "create", { title: title.trim(), category }); resetForm(); await load(); }
    setBusy(false);
  }

  async function addSource() {
    if (!db || !userId || !title.trim()) return;
    if (sourceUri && !/^https?:\/\//i.test(sourceUri)) { setError("L’URL doit commencer par http:// ou https://."); return; }
    setBusy(true); setError("");
    const { data, error } = await db.from("sources").insert({ owner_id: userId, project_id: projectId || null, dossier_id: dossierId || null, source_type: sourceType, title: title.trim(), source_uri: sourceUri.trim() || null, excerpt: excerpt.trim() || null }).select("id").single();
    if (error) setError(error.message); else { await logActivity("source", data.id, "capture", { title: title.trim() }); resetForm(); await load(); }
    setBusy(false);
  }

  async function uploadDocument(file?: File) {
    if (!file || !client || !db || !userId) return;
    if (file.size > MAX_FILE_SIZE) { setError("Fichier trop volumineux : limite Mio fixée à 10 Mo."); return; }
    if (file.type && !ACCEPTED.has(file.type)) { setError("Format non autorisé. Utilise PDF, PNG, JPEG, WebP, TXT, DOCX, XLSX ou PPTX."); return; }
    setBusy(true); setError("");
    const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-140) || "document";
    const path = projectId + "/" + crypto.randomUUID() + "-" + safeName;
    try {
      const uploaded = await client.storage.from(BUCKET).upload(userId + "/" + path, file, { contentType: file.type || "application/octet-stream", upsert: false });
      if (uploaded.error) throw uploaded.error;
      const { data, error } = await db.from("documents").insert({ owner_id: userId, project_id: projectId || null, dossier_id: dossierId || null, source_id: null, storage_path: userId + "/" + path, filename: file.name, mime_type: file.type || null, size_bytes: file.size }).select("id").single();
      if (error) { await client.storage.from(BUCKET).remove([userId + "/" + path]); throw error; }
      await logActivity("document", data.id, "upload", { filename: file.name, size_bytes: file.size });
      setMessage("Document ajouté à l’espace privé Mio."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Téléversement impossible."); }
    finally { setBusy(false); }
  }

  async function openDocument(file: DocumentRow) {
    if (!client) return;
    const { data, error } = await client.storage.from(BUCKET).createSignedUrl(file.storage_path, 60);
    if (error) { setError(error.message); return; }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function removeRecord(type: Tab, id: string) {
    if (!db || !client || !confirm("Supprimer définitivement cet élément ?")) return;
    setBusy(true); setError("");
    try {
      if (type === "documents") {
        const file = documents.find(x => x.id === id);
        if (file) { const removed = await client.storage.from(BUCKET).remove([file.storage_path]); if (removed.error) throw removed.error; }
        const result = await db.from("documents").delete().eq("id", id); if (result.error) throw result.error;
      } else if (type === "dossiers") {
        const result = await db.from("dossiers").delete().eq("id", id); if (result.error) throw result.error;
        if (selectedDossierId === id) setSelectedDossierId("");
      } else if (type === "memories") {
        const result = await db.from("memories").delete().eq("id", id); if (result.error) throw result.error;
      } else {
        const result = await db.from("sources").delete().eq("id", id); if (result.error) throw result.error;
      }
      await logActivity(type === "dossiers" ? "dossier" : type === "memories" ? "memory" : type === "sources" ? "source" : "document", id, "delete");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Suppression impossible."); }
    finally { setBusy(false); }
  }

  const selectedProject = projects.find(p => p.id === projectId);
  const selectedDossier = dossiers.find(d => d.id === selectedDossierId);
  const dossierWorkItems = workItems.filter(item => item.dossier_id === selectedDossierId);
  const dossierMemories = memories.filter(item => item.project_id === selectedDossier?.project_id);
  const dossierSources = sources.filter(item => item.dossier_id === selectedDossierId);
  const dossierDocuments = documents.filter(item => item.dossier_id === selectedDossierId);
  const visibleDossiers = dossiers.filter(x => !projectId || x.project_id === projectId);
  const visibleMemories = memories.filter(x => !projectId || x.project_id === projectId || x.project_id === null);
  const visibleSources = sources.filter(x => !projectId || x.project_id === projectId || x.project_id === null);
  const visibleDocuments = documents.filter(x => !projectId || x.project_id === projectId || x.project_id === null);
  const tabs: { id: Tab; label: string; icon: typeof FolderOpen }[] = [
    { id: "dossiers", label: "Dossiers", icon: FolderOpen }, { id: "memories", label: "Mémoires", icon: Brain },
    { id: "sources", label: "Sources", icon: Link2 }, { id: "documents", label: "Documents", icon: FileText }
  ];

  return <main style={{minHeight:"100vh",background:"#f5f7fb",color:"#172033",padding:"28px 18px",fontFamily:"Inter,system-ui,sans-serif"}}>
    <div style={{maxWidth:1120,margin:"0 auto"}}>
      <a href="/mio" style={{display:"inline-flex",alignItems:"center",gap:8,color:"#52627b",textDecoration:"none",fontSize:14,marginBottom:22}}><ArrowLeft size={16}/> Retour à Mio Workspace</a>
      <header style={{display:"flex",justifyContent:"space-between",gap:16,alignItems:"center",flexWrap:"wrap",marginBottom:24}}>
        <div><div style={{fontSize:11,fontWeight:800,letterSpacing:".13em",color:"#687895"}}>MIO · MÉMOIRE PERSISTANTE</div><h1 style={{fontSize:30,margin:"8px 0 5px"}}>Dossiers & connaissances</h1><p style={{margin:0,color:"#687895"}}>{email || "Session Mio"} · données privées par compte</p></div>
        <button onClick={() => void load()} disabled={busy} style={btn}><RefreshCw size={15}/> Actualiser</button>
      </header>
      {!userId ? <section style={panel}><strong>Connexion requise</strong><p>{error || "Vérification de la session…"}</p><a href="/mio">Ouvrir Mio Workspace</a></section> : <>
        <section style={{...panel,display:"flex",alignItems:"center",gap:14,flexWrap:"wrap",marginBottom:18}}>
          <label style={{fontWeight:700,fontSize:13}}>Projet</label><select value={projectId} onChange={e=>setProjectId(e.target.value)} style={{...field,maxWidth:360}}><option value="">Tous les projets</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <span style={{fontSize:13,color:"#687895"}}>{selectedProject?.name || "Vue transversale"}</span>
        </section>
        <nav style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:18}}>{tabs.map(t=><button key={t.id} onClick={()=>{setTab(t.id);resetForm();}} style={{...btn,background:tab===t.id?"#172f55":"white",color:tab===t.id?"white":"#33415b",borderColor:tab===t.id?"#172f55":"#dce3ed"}}><t.icon size={15}/>{t.label}</button>)}</nav>
        {tab === "dossiers" && selectedDossier && <section style={{...panel,marginBottom:18}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start",flexWrap:"wrap"}}>
            <div><div style={{fontSize:11,fontWeight:800,letterSpacing:".1em",color:"#687895"}}>DOSSIER CLOUD · DONNÉES REÇUES DE SUPABASE</div><h2 style={{fontSize:20,margin:"7px 0"}}>{selectedDossier.title}</h2><p style={{margin:0,color:"#687895"}}>{selectedDossier.description || "Aucune description enregistrée"} · {selectedDossier.status}</p></div>
            <button onClick={()=>setSelectedDossierId("")} style={btn}>Fermer</button>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:10,marginTop:16}}>
            <div><strong>{dossierWorkItems.length}</strong><div style={{fontSize:12,color:"#687895"}}>Éléments de travail</div></div>
            <div><strong>{dossierMemories.length}</strong><div style={{fontSize:12,color:"#687895"}}>Mémoires du projet</div></div>
            <div><strong>{dossierSources.length}</strong><div style={{fontSize:12,color:"#687895"}}>Sources liées</div></div>
            <div><strong>{dossierDocuments.length}</strong><div style={{fontSize:12,color:"#687895"}}>Documents liés</div></div>
          </div>
          {selectedDossier.content && Object.keys(selectedDossier.content).length > 0 ? <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",background:"#f7f9fc",padding:12,borderRadius:10,fontSize:12,marginTop:14}}>{JSON.stringify(selectedDossier.content,null,2)}</pre> : <p style={{fontSize:13,color:"#687895",marginTop:14}}>Aucun contenu structuré n’est encore enregistré dans ce dossier.</p>}
          {dossierWorkItems.length > 0 && <div style={{marginTop:14}}><strong>Travail en cours</strong>{dossierWorkItems.map(item=><div key={item.id} style={{padding:"9px 0",borderBottom:"1px solid #edf0f5"}}><strong>{item.title}</strong><p style={{margin:"4px 0",fontSize:13,color:"#687895"}}>{item.content || "Sans détail"} · {item.status}</p></div>)}</div>}
          {dossierSources.length > 0 && <div style={{marginTop:14}}><strong>Sources</strong>{dossierSources.map(source=><p key={source.id} style={{fontSize:13,margin:"7px 0"}}>{source.title} · {source.source_type}</p>)}</div>}
          {dossierDocuments.length > 0 && <div style={{marginTop:14}}><strong>Documents</strong>{dossierDocuments.map(file=><p key={file.id} style={{fontSize:13,margin:"7px 0"}}>{file.filename}</p>)}</div>}
        </section>}
        {error && <div role="alert" style={{...panel,borderColor:"#f1b7b7",color:"#9b2525",marginBottom:14}}>{error}</div>}
        {message && <p role="status" style={{color:"#496b55",fontSize:13}}>{message}</p>}
        <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,320px),1fr))",gap:16,alignItems:"start"}}>
          <div style={panel}>
            <h2 style={{fontSize:17,margin:"0 0 15px"}}>{tab==="dossiers"?"Nouveau dossier":tab==="memories"?"Nouvelle mémoire":tab==="sources"?"Enregistrer une source":"Ajouter un document"}</h2>
            {tab !== "documents" && <><label style={label}>Titre</label><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="Titre clair" style={field}/></>}
            {tab==="dossiers" && <><label style={label}>Description</label><textarea value={description} onChange={e=>setDescription(e.target.value)} rows={4} style={field} placeholder="Objectif, périmètre et contexte…"/><button disabled={busy||!title.trim()||!projectId} onClick={()=>void addDossier()} style={primary}><Plus size={15}/> Créer le dossier</button></>}
            {tab==="memories" && <><label style={label}>Contenu</label><textarea value={content} onChange={e=>setContent(e.target.value)} rows={5} style={field} placeholder="Information durable à conserver…"/><label style={label}>Catégorie</label><select value={category} onChange={e=>setCategory(e.target.value)} style={field}><option value="decision">Décision</option><option value="preference">Préférence</option><option value="constraint">Contrainte</option><option value="fact">Fait vérifié</option><option value="process">Méthode</option><option value="general">Général</option></select><label style={label}>Confiance</label><select value={confidence} onChange={e=>setConfidence(e.target.value)} style={field}><option value="confirmed">Confirmé</option><option value="probable">Probable</option><option value="unverified">Non vérifié</option><option value="assumption">Hypothèse</option></select><button disabled={busy||!title.trim()||!content.trim()} onClick={()=>void addMemory()} style={primary}><Plus size={15}/> Enregistrer la mémoire</button></>}
            {tab==="sources" && <><label style={label}>Type</label><select value={sourceType} onChange={e=>setSourceType(e.target.value)} style={field}><option value="manual">Note manuelle</option><option value="chatgpt_conversation">Conversation ChatGPT</option><option value="uploaded_document">Document importé</option><option value="url">Page web</option><option value="other">Autre</option></select><label style={label}>URL (facultative)</label><input value={sourceUri} onChange={e=>setSourceUri(e.target.value)} style={field} placeholder="https://…"/><label style={label}>Extrait / référence</label><textarea value={excerpt} onChange={e=>setExcerpt(e.target.value)} rows={3} style={field}/><label style={label}>Dossier lié</label><select value={dossierId} onChange={e=>setDossierId(e.target.value)} style={field}><option value="">Aucun</option>{visibleDossiers.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select><button disabled={busy||!title.trim()} onClick={()=>void addSource()} style={primary}><Plus size={15}/> Enregistrer la source</button></>}
            {tab==="documents" && <><p style={{fontSize:13,color:"#687895",lineHeight:1.5}}>Stockage privé. PDF, images, TXT, DOCX, XLSX, PPTX · limite applicative 10 Mo par fichier.</p><label style={label}>Dossier lié (facultatif)</label><select value={dossierId} onChange={e=>setDossierId(e.target.value)} style={field}><option value="">Aucun</option>{visibleDossiers.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select><label style={{...btn,display:"flex",justifyContent:"center",cursor:"pointer",marginTop:12}}><Upload size={16}/> Choisir un fichier<input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx,.xlsx,.pptx" hidden onChange={e=>{void uploadDocument(e.target.files?.[0]);e.currentTarget.value="";}}/></label></>}
          </div>
          <div style={panel}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,marginBottom:14}}><h2 style={{fontSize:17,margin:0}}>{tabs.find(t=>t.id===tab)?.label} enregistrés</h2><span style={{fontSize:12,color:"#687895"}}>{tab==="dossiers"?visibleDossiers.length:tab==="memories"?visibleMemories.length:tab==="sources"?visibleSources.length:visibleDocuments.length} élément(s)</span></div>
            <div style={{display:"grid",gap:10}}>
              {tab==="dossiers" && visibleDossiers.map(x=><article key={x.id} style={item}><div><strong>{x.title}</strong><p>{x.description || "Aucune description"}</p><small>{x.status}</small><div><button onClick={()=>setSelectedDossierId(x.id)} style={{...btn,marginTop:7}}>Ouvrir le dossier</button></div></div><button aria-label="Supprimer le dossier" onClick={()=>void removeRecord(tab,x.id)} style={iconBtn}><Trash2 size={15}/></button></article>)}
              {tab==="memories" && visibleMemories.map(x=><article key={x.id} style={item}><div><strong>{x.title}</strong><p>{x.content}</p><small>{x.category} · {x.confidence}</small></div><button aria-label="Supprimer la mémoire" onClick={()=>void removeRecord(tab,x.id)} style={iconBtn}><Trash2 size={15}/></button></article>)}
              {tab==="sources" && visibleSources.map(x=><article key={x.id} style={item}><div><strong>{x.title}</strong><p>{x.excerpt || x.source_uri || "Source sans extrait"}</p><small>{x.source_type}{x.source_uri ? " · " + x.source_uri : ""}</small></div><button aria-label="Supprimer la source" onClick={()=>void removeRecord(tab,x.id)} style={iconBtn}><Trash2 size={15}/></button></article>)}
              {tab==="documents" && visibleDocuments.map(x=><article key={x.id} style={item}><div><strong>{x.filename}</strong><p>{x.mime_type || "Type inconnu"} · {x.size_bytes ? (x.size_bytes/1024/1024).toFixed(2)+" Mo" : "Taille inconnue"}</p><button onClick={()=>void openDocument(x)} style={{...btn,marginTop:6}}><ExternalLink size={14}/> Ouvrir (lien privé 60 s)</button></div><button aria-label="Supprimer le document" onClick={()=>void removeRecord(tab,x.id)} style={iconBtn}><Trash2 size={15}/></button></article>)}
              {((tab==="dossiers"&&!visibleDossiers.length)||(tab==="memories"&&!visibleMemories.length)||(tab==="sources"&&!visibleSources.length)||(tab==="documents"&&!visibleDocuments.length)) && <p style={{color:"#7b879a",fontSize:14}}>Aucun élément enregistré dans cette vue.</p>}
            </div>
          </div>
        </section>
      </>}
    </div>
  </main>;
}

const panel: React.CSSProperties = { background:"white",border:"1px solid #e0e6ef",borderRadius:16,padding:18,boxShadow:"0 3px 12px rgba(20,40,70,.04)" };
const field: React.CSSProperties = { width:"100%",boxSizing:"border-box",padding:"10px 12px",border:"1px solid #d7dfeb",borderRadius:9,margin:"6px 0 12px",font:"inherit",fontSize:14,background:"white" };
const label: React.CSSProperties = { display:"block",fontSize:12,fontWeight:700,color:"#53627a",marginTop:10 };
const btn: React.CSSProperties = { display:"inline-flex",alignItems:"center",gap:8,padding:"9px 12px",border:"1px solid #d7dfeb",borderRadius:9,background:"white",color:"#33415b",fontWeight:650,fontSize:13,cursor:"pointer" };
const primary: React.CSSProperties = { ...btn,background:"#172f55",borderColor:"#172f55",color:"white",marginTop:8 };
const item: React.CSSProperties = { display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start",padding:"12px 0",borderBottom:"1px solid #edf0f5" };
const iconBtn: React.CSSProperties = { border:0,background:"#fff2f2",color:"#a33b3b",borderRadius:8,padding:8,cursor:"pointer" };

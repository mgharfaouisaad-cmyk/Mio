"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowUpRight, BrainCircuit, Check, CircleHelp, FolderKanban, Plus, Search, ShieldCheck, Sparkles, Trash2 } from "lucide-react";

type Project = { id: string; name: string; description: string; createdAt: string };
type Entry = { id: string; projectId: string; kind: "task" | "note" | "decision"; title: string; body: string; done: boolean; createdAt: string };
const STORE = "genesis-core-mio-v1";

export default function MioWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [active, setActive] = useState("");
  const [query, setQuery] = useState("");
  const [draftProject, setDraftProject] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [kind, setKind] = useState<Entry["kind"]>("note");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const data = JSON.parse(raw) as { projects?: Project[]; entries?: Entry[]; active?: string };
        setProjects(data.projects ?? []);
        setEntries(data.entries ?? []);
        setActive(data.active ?? data.projects?.[0]?.id ?? "");
      }
    } catch { /* Invalid local draft is ignored; no remote data is touched. */ }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(STORE, JSON.stringify({ projects, entries, active }));
  }, [projects, entries, active, ready]);

  const current = projects.find(p => p.id === active);
  const visible = useMemo(() => entries.filter(e => e.projectId === active && (query === "" || (e.title + " " + e.body).toLowerCase().includes(query.toLowerCase()))), [entries, active, query]);
  const addProject = () => {
    const name = draftProject.trim();
    if (!name) return;
    const p = { id: crypto.randomUUID(), name, description: "Espace de travail indépendant", createdAt: new Date().toISOString() };
    setProjects(v => [...v, p]); setActive(p.id); setDraftProject("");
  };
  const addEntry = () => {
    if (!active || !draftTitle.trim()) return;
    setEntries(v => [{ id: crypto.randomUUID(), projectId: active, kind, title: draftTitle.trim(), body: draftBody.trim(), done: false, createdAt: new Date().toISOString() }, ...v]);
    setDraftTitle(""); setDraftBody("");
  };
  const removeEntry = (id: string) => setEntries(v => v.filter(e => e.id !== id));
  const toggleTask = (id: string) => setEntries(v => v.map(e => e.id === id ? { ...e, done: !e.done } : e));
  const removeProject = (id: string) => {
    setProjects(v => v.filter(p => p.id !== id));
    setEntries(v => v.filter(e => e.projectId !== id));
    if (active === id) setActive(projects.find(p => p.id !== id)?.id ?? "");
  };

  return <main className="mio-app">
    <aside className="mio-sidebar">
      <a className="mio-brand" href="/"><span className="mio-mark">M</span><span>GENESIS <small>CORE</small></span></a>
      <div className="mio-side-label">ESPACE DE TRAVAIL</div>
      <div className="mio-nav active"><BrainCircuit size={17}/> Mio · Compagnon</div>
      <div className="mio-side-label mio-project-label">PROJETS <button aria-label="Ajouter un projet" onClick={() => document.getElementById("new-project")?.focus()}><Plus size={15}/></button></div>
      {projects.map(p => <button key={p.id} className={"mio-project-link " + (p.id === active ? "selected" : "")} onClick={() => setActive(p.id)}><FolderKanban size={15}/><span>{p.name}</span></button>)}
      <div className="mio-sidebar-bottom"><ShieldCheck size={15}/> Espaces cloisonnés</div>
    </aside>
    <section className="mio-main">
      <header className="mio-topbar"><div><span className="mio-crumb">GENESIS CORE</span><span className="mio-slash">/</span><strong>Mio Workspace</strong></div><span className="mio-local"><i/> Prototype local · données sur cet appareil</span></header>
      <div className="mio-content">
        <div className="mio-welcome"><div><div className="mio-eyebrow"><Sparkles size={14}/> INTELLIGENCE DE TRAVAIL</div><h1>Bonjour. Je suis <em>Mio.</em></h1><p>Un centre de continuité pour organiser les projets, conserver les décisions et transformer les idées en travail vérifiable.</p></div><div className="mio-orb"><BrainCircuit size={43}/></div></div>
        <div className="mio-stats"><article><span>Projets</span><strong>{projects.length}</strong><small>Espaces indépendants</small></article><article><span>Éléments suivis</span><strong>{entries.length}</strong><small>Tâches, notes, décisions</small></article><article><span>À accomplir</span><strong>{entries.filter(e => e.kind === "task" && !e.done).length}</strong><small>Tâches ouvertes</small></article></div>
        <section className="mio-panel mio-create-project"><div className="mio-panel-heading"><div><h2>Créer un espace projet</h2><p>Chaque projet possède ses propres éléments.</p></div><FolderKanban size={19}/></div><div className="mio-inline-form"><input id="new-project" value={draftProject} onChange={e => setDraftProject(e.target.value)} onKeyDown={e => e.key === "Enter" && addProject()} placeholder="Nom du nouveau projet"/><button onClick={addProject} disabled={!draftProject.trim()}><Plus size={16}/> Créer l’espace</button></div></section>
        {current ? <section className="mio-work-area">
          <div className="mio-section-head"><div><div className="mio-eyebrow">ESPACE ACTIF</div><h2>{current.name}</h2><p>{current.description}</p></div><button className="mio-delete-project" onClick={() => { if (confirm("Supprimer cet espace et tous ses éléments locaux ?")) removeProject(current.id); }}><Trash2 size={14}/> Supprimer</button></div>
          <div className="mio-toolbar"><div className="mio-search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Rechercher dans ce projet…"/></div><span>{visible.length} élément(s)</span></div>
          <div className="mio-columns"><div className="mio-panel mio-entry-form"><div className="mio-panel-heading"><div><h3>Ajouter au dossier</h3><p>Capturer une information utile.</p></div><Plus size={18}/></div><div className="mio-kind-tabs">{(["note","task","decision"] as const).map(k => <button key={k} className={kind === k ? "chosen" : ""} onClick={() => setKind(k)}>{k === "note" ? "Note" : k === "task" ? "Tâche" : "Décision"}</button>)}</div><label>Titre</label><input value={draftTitle} onChange={e => setDraftTitle(e.target.value)} placeholder="Un titre clair"/><label>Contexte / détails</label><textarea value={draftBody} onChange={e => setDraftBody(e.target.value)} rows={4} placeholder="Source, contexte, prochaine étape…"/><button className="mio-primary" onClick={addEntry} disabled={!draftTitle.trim()}>Enregistrer</button></div>
          <div className="mio-panel mio-list-panel"><div className="mio-panel-heading"><div><h3>Fil de travail</h3><p>Les informations de ce projet uniquement.</p></div><Activity size={18}/></div>{visible.length ? <div className="mio-entry-list">{visible.map(e => <article className="mio-entry" key={e.id}><div className={"mio-entry-type " + e.kind}>{e.kind === "note" ? "NOTE" : e.kind === "task" ? "TÂCHE" : "DÉCISION"}</div><div className="mio-entry-copy"><strong className={e.done ? "completed" : ""}>{e.title}</strong>{e.body && <p>{e.body}</p>}<small>{new Date(e.createdAt).toLocaleString("fr-FR")}</small></div>{e.kind === "task" && <button className="mio-icon-btn" title="Changer le statut" onClick={() => toggleTask(e.id)}><Check size={16}/></button>}<button className="mio-icon-btn danger" title="Supprimer" onClick={() => removeEntry(e.id)}><Trash2 size={15}/></button></article>)}</div> : <div className="mio-empty"><CircleHelp size={25}/><strong>Aucun élément pour le moment</strong><span>Ajoute une note, une tâche ou une décision pour commencer.</span></div>}</div></div>
        </section> : <section className="mio-empty mio-no-project"><FolderKanban size={28}/><strong>Ton espace de travail commence ici.</strong><span>Crée un projet pour que Mio puisse organiser ses dossiers et ses décisions.</span></section>}
        <footer className="mio-footer"><span>GENESIS CORE · MIO</span><span>Les données de cette version restent dans le stockage local de ce navigateur.</span></footer>
      </div>
    </section>
  </main>;
}

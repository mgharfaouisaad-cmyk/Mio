"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, BrainCircuit, Check, CircleHelp, FolderKanban, Plus, Search, ShieldCheck, Sparkles, Trash2, Cloud, LogOut, LockKeyhole, PlayCircle, Clock3, ArrowRight } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { loadMioCloudWorkspace, saveMioWorkspaceToCloud, previewMioWorkspaceTransfer, transferMioWorkspaceWithoutOverwrite, deleteMioCloudEntry, deleteMioCloudProject, type MioTransferPreview } from "@/lib/mio/repository";
import { appendLegacyWorkspaceSnapshot, parseLegacyWorkspaceArchive, claimLegacyWorkspaceSnapshot, type LegacyWorkspaceSnapshot } from "@/lib/mio/local-workspace.mjs";

type Project = { id: string; name: string; description: string; createdAt: string };
type Entry = { id: string; projectId: string; kind: "task" | "note" | "decision"; title: string; body: string; done: boolean; createdAt: string; confidence?: "confirmed" | "probable" | "unverified"; source?: string; verification?: "verified" | "to_check" | "not_applicable"; decisionStatus?: "active" | "superseded" };
const STORE = "genesis-core-mio-v1";
const PRESERVED_LOCAL_STORE = "mio-local-preserved-before-cloud-v1";
const LEGACY_UNASSIGNED_STORE = "mio-legacy-unassigned-workspace-v1";
function quarantineLegacyWorkspaceSnapshot() {
  try {
    const currentRaw = localStorage.getItem(STORE) ?? "";
    if (!currentRaw) return;
    const current = JSON.parse(currentRaw) as { projects?: Project[]; entries?: Entry[] };
    const hasUserData = (current.projects ?? []).some(project =>
      !seedProjects.some(seed => seed.id === project.id && seed.name === project.name && seed.description === project.description)
    ) || (current.entries ?? []).some(entry =>
      !seedEntries.some(seed => seed.id === entry.id && seed.title === entry.title && seed.body === entry.body)
    );
    if (!hasUserData) return;
    const nextArchive = appendLegacyWorkspaceSnapshot(
      localStorage.getItem(LEGACY_UNASSIGNED_STORE),
      currentRaw,
      new Date().toISOString(),
    );
    if (nextArchive) localStorage.setItem(LEGACY_UNASSIGNED_STORE, nextArchive);
  } catch {
    // Quarantine is best-effort; never block authentication or delete the source draft.
  }
}
const preservedLocalStoreKey = (ownerId: string) => `${PRESERVED_LOCAL_STORE}:${ownerId}`;

// Initial project map and continuity notes. Stable IDs make seeding repeatable;
// existing user projects and entries are always retained.
const seedProjects: Project[] = [
  { id: "a1000000-0000-4000-8000-000000000001", name: "GENESIS CORE — Mio", description: "Compagnon de continuité, d'analyse et de pilotage du travail dans ChatGPT.", createdAt: "2026-12-29T00:00:00.000Z" }
];
const seedEntries: Entry[] = [
  { id: "b1000000-0000-4000-8000-000000000001", projectId: seedProjects[0].id, kind: "note", title: "Mandat de Mio et règles de continuité", body: "Mio est le compagnon de travail numérique de GENESIS CORE. Sa mission est de retrouver le contexte disponible dans ChatGPT, organiser les dossiers, suivre les décisions, vérifier les livrables et faire avancer les projets. Priorité à Mio dans GENESIS. Audit avant modification ; préserver main ; travailler sur mio-core. Ne pas mélanger les projets. Aucune dépense ou API payante sans accord. Cette note est une synthèse, pas un import automatique des conversations.", done: false, createdAt: "2026-12-29T00:00:00.000Z" },
  { id: "b1000000-0000-4000-8000-000000000011", projectId: seedProjects[0].id, kind: "task", title: "Intégrer les dossiers, mémoires, sources et documents", body: "Prochaine étape de la feuille de route GENESIS CORE : rendre les dossiers, mémoires, sources et documents consultables et modifiables depuis l'espace Mio. Commencer par vérifier le schéma existant, les politiques RLS et les fonctions de dépôt ; aucune migration destructive.", done: false, createdAt: "2026-12-29T00:00:00.000Z", confidence: "confirmed", source: "Feuille de route GENESIS CORE — README.md", verification: "verified" }
];

export default function MioWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [active, setActive] = useState("");
  const [query, setQuery] = useState("");
  const [draftProject, setDraftProject] = useState("");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [draftSource, setDraftSource] = useState("");
  const [draftConfidence, setDraftConfidence] = useState<Entry["confidence"]>("unverified");
  const [draftVerification, setDraftVerification] = useState<Entry["verification"]>("to_check");
  const [kind, setKind] = useState<Entry["kind"]>("note");
  const [ready, setReady] = useState(false);
  const [authResolved, setAuthResolved] = useState(false);
  const [deletedSeedProjects, setDeletedSeedProjects] = useState<string[]>([]);
  const [deletedSeedEntries, setDeletedSeedEntries] = useState<string[]>([]);
  const [authUser, setAuthUser] = useState<{ id: string; email?: string } | null>(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [cloudConnected, setCloudConnected] = useState(false);
  const [cloudEmpty, setCloudEmpty] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudMessage, setCloudMessage] = useState("");
  const [transferPreview, setTransferPreview] = useState<MioTransferPreview | null>(null);
  const [localSnapshotAvailable, setLocalSnapshotAvailable] = useState(false);
  const [legacyRecoverySnapshots, setLegacyRecoverySnapshots] = useState<LegacyWorkspaceSnapshot[]>([]);
  const [legacyRecoverySource, setLegacyRecoverySource] = useState<LegacyWorkspaceSnapshot | null>(null);
  const [selectedLegacySnapshotId, setSelectedLegacySnapshotId] = useState("");
  const skipNextCloudAutosave = useRef(false);
  const activeUserIdRef = useRef<string | null>(null);
  const [assistantDraft, setAssistantDraft] = useState("");
  type Conversation = { id: string; title: string; project_id: string | null; status: "active" | "archived"; created_at: string; updated_at: string };
  type AssistantMessage = { role: "user" | "assistant"; content: string; metadata?: { delivery_status?: "awaiting_assistant" | "completed" | "failed"; failure_reason?: string; actions?: Array<{ title: string; description: string }> }; deliveryStatus?: "awaiting_assistant" | "completed" | "failed" | "unknown"; failureReason?: string; actions?: Array<{ title: string; description: string; saved?: boolean }> };
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState("");
  const [conversationBusy, setConversationBusy] = useState(false);
  const [conversationError, setConversationError] = useState("");
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([]);
  const assistantRequestRef = useRef<AbortController | null>(null);
  const assistantSendingRef = useRef(false);
  const [assistantError, setAssistantError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get("auth_error");
    if (!authError) return;
    const messages: Record<string, string> = {
      missing_code: "Le lien de confirmation est incomplet. Demande un nouveau message de confirmation.",
      auth_unavailable: "Le service d'authentification est momentanément indisponible.",
      confirmation_failed: "Le lien est invalide ou expiré. Demande un nouveau lien puis réessaie.",
    };
    setAuthError(messages[authError] ?? "La confirmation du compte n'a pas abouti. Réessaie.");
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  useEffect(() => {
    let savedProjects: Project[] = [];
    let savedEntries: Entry[] = [];
    let savedActive = "";
    let savedDeletedProjects: string[] = [];
    let savedDeletedEntries: string[] = [];
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const data = JSON.parse(raw) as { projects?: Project[]; entries?: Entry[]; active?: string };
        savedProjects = Array.isArray(data.projects) ? data.projects : [];
        savedEntries = Array.isArray(data.entries) ? data.entries : [];
        savedActive = typeof data.active === "string" ? data.active : "";
        savedDeletedProjects = Array.isArray((data as any).deletedSeedProjects) ? (data as any).deletedSeedProjects.filter((id: unknown): id is string => typeof id === "string") : [];
        savedDeletedEntries = Array.isArray((data as any).deletedSeedEntries) ? (data as any).deletedSeedEntries.filter((id: unknown): id is string => typeof id === "string") : [];
      }
    } catch { /* Keep the original local draft untouched; seed a safe workspace in memory. */ }
    const projectIds = new Set(savedProjects.map(project => project.id));
    const entryIds = new Set(savedEntries.map(entry => entry.id));
    const mergedProjects = [...savedProjects, ...seedProjects.filter(project => !projectIds.has(project.id) && !savedDeletedProjects.includes(project.id))];
    const mergedEntries = [...savedEntries, ...seedEntries.filter(entry => !entryIds.has(entry.id) && !savedDeletedEntries.includes(entry.id))];
    setDeletedSeedProjects(savedDeletedProjects);
    setDeletedSeedEntries(savedDeletedEntries);
    setProjects(mergedProjects);
    setEntries(mergedEntries);
    setActive(mergedProjects.some(project => project.id === savedActive) ? savedActive : (mergedProjects[0]?.id ?? ""));
    setReady(true);
  }, []);

  useEffect(() => {
    // Shared local storage is anonymous-only. Authenticated workspaces persist through
    // the owner-scoped cloud API and must never write private data into the shared key.
    if (ready && authResolved && !authUser) localStorage.setItem(STORE, JSON.stringify({ projects, entries, active, deletedSeedProjects, deletedSeedEntries }));
  }, [projects, entries, active, deletedSeedProjects, deletedSeedEntries, ready, authResolved, authUser?.id]);
  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) {
      setAuthResolved(true);
      return;
    }
    // Subscribe before the fallback lookup: INITIAL_SESSION wins if it arrives first.
    let sessionInitialized = false;
    const applyIdentity = (user: { id: string; email?: string } | null) => {
      sessionInitialized = true;
      const previousUserId = activeUserIdRef.current;
      const nextUserId = user?.id ?? null;
      activeUserIdRef.current = nextUserId;
      setAuthUser(user ? { id: user.id, email: user.email } : null);
      // Never expose a previous account's workspace after logout or during another account's first load.
      if (previousUserId !== nextUserId) {
        setProjects(seedProjects);
        setEntries(seedEntries);
        setActive(seedProjects[0]?.id ?? "");
        setCloudConnected(false);
        setCloudEmpty(false);
        setTransferPreview(null);
        setLocalSnapshotAvailable(Boolean(nextUserId && localStorage.getItem(preservedLocalStoreKey(nextUserId))));
        assistantRequestRef.current?.abort();
        assistantRequestRef.current = null;
        setAssistantBusy(false);
        setAssistantMessages([]);
        setConversations([]);
        setActiveConversationId("");
        setConversationError("");
        setAssistantError("");
        setCloudMessage(nextUserId ? "Changement de compte : espace isolé, chargement de la mémoire du nouveau compte." : "Déconnexion : les données privées restent dans la sauvegarde propre au compte.");
      }
      setAuthResolved(true);
      if (user) {
        quarantineLegacyWorkspaceSnapshot();
        setLegacyRecoverySnapshots(parseLegacyWorkspaceArchive(localStorage.getItem(LEGACY_UNASSIGNED_STORE), user.id));
        setLegacyRecoverySource(null);
        setSelectedLegacySnapshotId("");
      } else {
        setLegacyRecoverySnapshots([]);
        setLegacyRecoverySource(null);
        setSelectedLegacySnapshotId("");
      }
      if (!user) {
        assistantRequestRef.current?.abort();
        assistantRequestRef.current = null;
        setAssistantBusy(false);
        setAssistantMessages([]);
        setConversations([]);
        setActiveConversationId("");
        setConversationError("");
        setAssistantError("");
        setCloudConnected(false);
        setCloudEmpty(false);
        setTransferPreview(null);
        // Do not restore a private account backup into the shared, anonymous workspace.
        // It remains keyed by owner and is offered again only after that same owner signs in.
        setProjects(seedProjects);
        setEntries(seedEntries);
        setActive(seedProjects[0]?.id ?? "");
        setLocalSnapshotAvailable(false);
        try {
          localStorage.setItem(STORE, JSON.stringify({
            projects: seedProjects, entries: seedEntries, active: seedProjects[0]?.id ?? "",
            deletedSeedProjects: [], deletedSeedEntries: [],
          }));
        } catch { /* Private data is still cleared from the active UI if local storage is unavailable. */ }
      }

    };
    const { data: listener } = client.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      applyIdentity(session?.user ? { id: session.user.id, email: session.user.email } : null);
    });
    void client.auth.getUser().then((result: { data: { user: { id: string; email?: string } | null }; error: unknown }) => {
      if (!sessionInitialized) applyIdentity(result.error ? null : result.data.user);
    }).catch(() => {
      if (!sessionInitialized) applyIdentity(null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!authUser) {
      setConversations([]);
      setActiveConversationId("");
      setAssistantMessages([]);
      return;
    }
    let cancelled = false;
    setConversationBusy(true);
    setConversationError("");
    // Clear the previous project's thread immediately while the new scoped history loads.
    setActiveConversationId("");
    setAssistantMessages([]);
    const projectQuery = cloudConnected && active ? "&projectId=" + encodeURIComponent(active) : "";
    fetch("/api/mio/conversations?" + projectQuery.slice(1), { cache: "no-store" })
      .then(async response => {
        const result = await response.json() as { conversations?: Conversation[]; error?: string };
        if (!response.ok) throw new Error(result.error || "Historique indisponible.");
        if (cancelled) return;
        const rows = result.conversations ?? [];
        setConversations(rows);
        if (rows.length) {
          const selected = rows[0];
          setActiveConversationId(selected.id);
          const threadScope = cloudConnected && active ? "&projectId=" + encodeURIComponent(active) : "";
          const threadResponse = await fetch("/api/mio/conversations?id=" + encodeURIComponent(selected.id) + threadScope, { cache: "no-store" });
          const thread = await threadResponse.json() as { messages?: Array<{ role: "user" | "assistant"; content: string; metadata?: AssistantMessage["metadata"] }>; error?: string };
          if (!threadResponse.ok) throw new Error(thread.error || "Chargement du fil impossible.");
          if (!cancelled) setAssistantMessages((thread.messages ?? []).map(message => ({
            role: message.role, content: message.content,
            deliveryStatus: message.role === "user" ? message.metadata?.delivery_status : undefined,
            failureReason: message.role === "user" ? message.metadata?.failure_reason : undefined,
            actions: message.role === "assistant" && Array.isArray(message.metadata?.actions)
              ? message.metadata.actions.map(action => ({ ...action, saved: false })) : undefined
          })));
        } else {
          setActiveConversationId("");
          setAssistantMessages([]);
        }
      })
      .catch(error => { if (!cancelled) setConversationError(error instanceof Error ? error.message : "Historique indisponible."); })
      .finally(() => { if (!cancelled) setConversationBusy(false); });
    return () => { cancelled = true; };
  }, [authUser?.id, active, cloudConnected]);

  useEffect(() => {
    if (!ready || !authUser) return;
    let cancelled = false;
    setCloudBusy(true);
    loadMioCloudWorkspace().then(({ projects: cloudProjects, entries: cloudEntries, hasCloudData }) => {
      if (cancelled) return;
      if (hasCloudData) {
        // Only an existing owner-scoped snapshot may be offered for recovery.
        // Anonymous shared drafts are unassigned and must never be attributed to this account.
        setLocalSnapshotAvailable(Boolean(localStorage.getItem(preservedLocalStoreKey(authUser.id))));
        skipNextCloudAutosave.current = true;
        setProjects(cloudProjects); setEntries(cloudEntries); setActive(cloudProjects[0]?.id ?? "");
        setCloudConnected(true); setCloudEmpty(false);
        setCloudMessage("Mémoire cloud chargée. Les données de ce compte sont isolées.");
      } else {
        setCloudEmpty(true);
        setCloudMessage("La base Mio est prête. Tes données locales attendent ton transfert explicite.");
      }
    }).catch(error => { if (!cancelled) setCloudMessage(error instanceof Error ? error.message : "Lecture cloud impossible."); })
      .finally(() => { if (!cancelled) setCloudBusy(false); });
    return () => { cancelled = true; };
  }, [ready, authUser]);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setAuthError("");
    const client = getSupabaseBrowserClient();
    if (!client) { setAuthError("La connexion Supabase n'est pas configurée pour cet environnement."); return; }
    setAuthBusy(true);
    try {
      const { error } = await client.auth.signInWithPassword({ email: authEmail.trim().toLowerCase(), password: authPassword });
      if (error) {
        const message = error.message.toLowerCase();
        setAuthError(message.includes("invalid login credentials")
          ? "Identifiants incorrects. Si tu as oublié ton mot de passe, utilise le lien de réinitialisation."
          : message.includes("email not confirmed")
            ? "L’adresse e-mail n’est pas encore confirmée. Vérifie le message de confirmation reçu."
            : error.message);
      } else {
        setAuthPassword("");
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Connexion impossible pour le moment.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) { setCloudMessage("Déconnexion impossible : " + error.message); return; }
    // Never load an account-scoped backup after sign-out. The SIGNED_OUT auth event
    // resets the visible workspace to anonymous seed data; the private backup stays
    // keyed by owner and is accessible only after that same owner signs in again.
    activeUserIdRef.current = null;
    setAuthUser(null);
    setProjects(seedProjects);
    setEntries(seedEntries);
    setActive(seedProjects[0]?.id ?? "");
    setLocalSnapshotAvailable(false);
    setLegacyRecoverySnapshots([]);
    setLegacyRecoverySource(null);
    setSelectedLegacySnapshotId("");
    setCloudConnected(false);
    setCloudEmpty(false);
    setTransferPreview(null);
    setCloudMessage("Déconnecté. Les données privées restent isolées dans la sauvegarde de leur compte.");
  }

  // Legacy seed IDs belong to independent products, not to GENESIS cloud memory.
  // Keep their local snapshots intact, but never include them in a Mio cloud transfer.
  const excludedSeedProjectIds = new Set([
    "a1000000-0000-4000-8000-000000000002", "a1000000-0000-4000-8000-000000000003",
    "a1000000-0000-4000-8000-000000000004", "a1000000-0000-4000-8000-000000000005",
    "a1000000-0000-4000-8000-000000000006", "a1000000-0000-4000-8000-000000000007",
    "a1000000-0000-4000-8000-000000000008", "a1000000-0000-4000-8000-000000000009",
    "a1000000-0000-4000-8000-000000000010",
  ]);
  const excludedSeedEntryIds = new Set([
    "b1000000-0000-4000-8000-000000000002", "b1000000-0000-4000-8000-000000000003",
    "b1000000-0000-4000-8000-000000000004", "b1000000-0000-4000-8000-000000000005",
    "b1000000-0000-4000-8000-000000000006", "b1000000-0000-4000-8000-000000000007",
    "b1000000-0000-4000-8000-000000000008", "b1000000-0000-4000-8000-000000000009",
    "b1000000-0000-4000-8000-000000000010",
  ]);

  function getCloudTransferSource() {
    const local = getLocalTransferSource();
    return {
      projects: local.projects.filter(project => !excludedSeedProjectIds.has(project.id)),
      entries: local.entries.filter(entry =>
        !excludedSeedEntryIds.has(entry.id) && !excludedSeedProjectIds.has(entry.projectId)
      ),
    };
  }

  function getLocalTransferSource() {
    if (legacyRecoverySource) {
      return { projects: legacyRecoverySource.projects, entries: legacyRecoverySource.entries };
    }
    if (localSnapshotAvailable) {
      const ownerId = authUser?.id;
      if (!ownerId) throw new Error("Connexion requise pour accéder à la copie locale préservée.");
      const raw = localStorage.getItem(preservedLocalStoreKey(ownerId));
      if (!raw) throw new Error("La copie locale préservée est introuvable. Aucun transfert n'a été lancé.");
      const snapshot = JSON.parse(raw) as { projects?: Project[]; entries?: Entry[] };
      if (!Array.isArray(snapshot.projects) || !Array.isArray(snapshot.entries)) throw new Error("La copie locale préservée est illisible.");
      return { projects: snapshot.projects, entries: snapshot.entries };
    }
    return { projects, entries };
  }

  async function previewLegacyRecovery(snapshotId: string) {
    const snapshot = legacyRecoverySnapshots.find(item => item.id === snapshotId);
    if (!snapshot) {
      setCloudMessage("L’archive sélectionnée n’est plus disponible. Actualise l’espace puis réessaie.");
      return;
    }
    setCloudBusy(true); setCloudMessage(""); setTransferPreview(null);
    setLegacyRecoverySource(snapshot);
    try {
      const projectsToPreview = snapshot.projects.filter(project => !excludedSeedProjectIds.has(project.id));
      const entriesToPreview = snapshot.entries.filter(entry =>
        !excludedSeedEntryIds.has(entry.id) && !excludedSeedProjectIds.has(entry.projectId)
      );
      const preview = await previewMioWorkspaceTransfer(projectsToPreview, entriesToPreview);
      setTransferPreview(preview);
      setCloudMessage("Archive non attribuée prévisualisée. Rien n’a été transféré ni attribué à ce compte.");
    } catch (error) {
      setLegacyRecoverySource(null);
      setCloudMessage(error instanceof Error ? error.message : "Prévisualisation de l’archive impossible.");
    } finally { setCloudBusy(false); }
  }

  async function compareLocalToCloud() {
    setCloudBusy(true); setCloudMessage(""); setTransferPreview(null);
    try {
      const local = getCloudTransferSource();
      const preview = await previewMioWorkspaceTransfer(local.projects, local.entries);
      setTransferPreview(preview);
      setCloudMessage("Comparaison terminée. Aucune donnée n'a été écrite.");
    } catch (error) {
      setCloudMessage(error instanceof Error ? error.message : "Comparaison impossible.");
    } finally { setCloudBusy(false); }
  }

  async function transferToCloud() {
    setCloudBusy(true); setCloudMessage("");
    try {
      const local = getLocalTransferSource();
      const cloudSource = getCloudTransferSource();
      const ownerId = authUser?.id;
      if (ownerId && !localSnapshotAvailable) {
        localStorage.setItem(preservedLocalStoreKey(ownerId), JSON.stringify({
          format: "mio-preserved-local-workspace",
          savedAt: new Date().toISOString(),
          projects: local.projects,
          entries: local.entries,
          active,
          deletedSeedProjects,
          deletedSeedEntries,
        }));
        setLocalSnapshotAvailable(true);
      }
      const result = await transferMioWorkspaceWithoutOverwrite(cloudSource.projects, cloudSource.entries);
      const cloud = await loadMioCloudWorkspace();
      skipNextCloudAutosave.current = true;
      setProjects(cloud.projects); setEntries(cloud.entries);
      setActive(cloud.projects[0]?.id ?? "");
      setCloudConnected(true); setCloudEmpty(false);
      const recoveryComplete = result.projectConflicts === 0
        && result.entryConflicts === 0
        && result.entriesWithMissingProject === 0;
      if (legacyRecoverySource && ownerId && recoveryComplete) {
        const archiveRaw = localStorage.getItem(LEGACY_UNASSIGNED_STORE);
        const claimedArchive = claimLegacyWorkspaceSnapshot(
          archiveRaw, legacyRecoverySource.workspaceRaw, ownerId, new Date().toISOString(),
        );
        if (claimedArchive) localStorage.setItem(LEGACY_UNASSIGNED_STORE, claimedArchive);
        setLegacyRecoverySnapshots(parseLegacyWorkspaceArchive(localStorage.getItem(LEGACY_UNASSIGNED_STORE), ownerId));
        setLegacyRecoverySource(null);
        setSelectedLegacySnapshotId("");
      }
      setTransferPreview(null);
      const recoveryNote = legacyRecoverySource && !recoveryComplete
        ? " L’archive reste conservée et non attribuée : résous les conflits ou les éléments sans projet avant de la clôturer."
        : "";
      setCloudMessage(`Vérification cloud réussie : ${result.projectsSaved} projets et ${result.entriesSaved} éléments ajoutés ; ${result.projectsAlreadyPresent + result.entriesAlreadyPresent} déjà présents. Conflits non écrasés : ${result.projectConflicts + result.entryConflicts} ; éléments sans projet compatible : ${result.entriesWithMissingProject}.` + recoveryNote);
    } catch (error) {
      setCloudMessage(error instanceof Error ? error.message : "Transfert interrompu. La copie locale est conservée.");
    } finally { setCloudBusy(false); }
  }

  useEffect(() => {
    if (!ready || !cloudConnected) return;
    if (skipNextCloudAutosave.current) {
      skipNextCloudAutosave.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      saveMioWorkspaceToCloud(projects, entries)
        .then(() => setCloudMessage("Toutes les modifications sont synchronisées avec Mio."))
        .catch(error => setCloudMessage(error instanceof Error ? error.message : "Échec de synchronisation."));
    }, 650);
    return () => window.clearTimeout(timer);
  }, [projects, entries, cloudConnected, ready]);


  const current = projects.find(p => p.id === active);
  const activeEntries = useMemo(() => entries.filter(entry => entry.projectId === active), [entries, active]);
  const visible = useMemo(() => activeEntries.filter(e => query === "" || (e.title + " " + e.body).toLowerCase().includes(query.toLowerCase())), [activeEntries, query]);
  const projectTasks = activeEntries.filter(entry => entry.kind === "task");
  const nextTask = [...projectTasks]
    .filter(entry => !entry.done)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0] ?? null;
  const latestDecision = [...activeEntries]
    .filter(entry => entry.kind === "decision" && (entry.decisionStatus ?? "active") === "active")
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null;
  const latestUpdate = [...activeEntries]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null;
  const completedTasks = projectTasks.filter(entry => entry.done).length;
  const taskProgress = projectTasks.length ? Math.round((completedTasks / projectTasks.length) * 100) : 0;
  const focusTask = () => {
    if (!nextTask) {
      setKind("task");
      document.getElementById("mio-draft-title")?.focus();
      return;
    }
    setQuery(nextTask.title);
    document.getElementById("mio-search")?.focus();
  };
  const addProject = () => {
    const name = draftProject.trim();
    if (!name) return;
    const p = { id: crypto.randomUUID(), name, description: "Espace de travail indépendant", createdAt: new Date().toISOString() };
    setProjects(v => [...v, p]); setActive(p.id); setDraftProject("");
  };
  const addEntry = () => {
    if (!active || !draftTitle.trim()) return;
    setEntries(v => [{ id: crypto.randomUUID(), projectId: active, kind, title: draftTitle.trim(), body: draftBody.trim(), done: false, createdAt: new Date().toISOString(), confidence: draftConfidence, source: draftSource.trim(), verification: draftVerification, decisionStatus: kind === "decision" ? "active" : undefined }, ...v]);
    setDraftTitle(""); setDraftBody(""); setDraftSource(""); setDraftConfidence("unverified"); setDraftVerification("to_check");
  };
  const removeEntry = async (id: string) => {
    try {
      // Complete the cloud deletion before changing local state; otherwise the autosave
      // effect could race the delete and recreate the row.
      if (cloudConnected) await deleteMioCloudEntry(id);
      setEntries(v => v.filter(e => e.id !== id));
      if (seedEntries.some(entry => entry.id === id)) setDeletedSeedEntries(v => v.includes(id) ? v : [...v, id]);
      setCloudMessage("Élément supprimé.");
    } catch (error) {
      setCloudMessage(error instanceof Error ? error.message : "Suppression impossible.");
    }
  };
  const toggleTask = (id: string) => setEntries(v => v.map(e => e.id === id ? { ...e, done: !e.done } : e));
  const supersedeDecision = (id: string) => {
    const target = entries.find(entry => entry.id === id);
    if (!target || target.kind !== "decision" || (target.decisionStatus ?? "active") !== "active") return;
    if (!confirm("Marquer cette décision comme remplacée ? Elle restera dans l’historique.")) return;
    setEntries(v => v.map(entry => entry.id === id ? { ...entry, decisionStatus: "superseded" } : entry));
  };
  const removeProject = async (id: string) => {
    try {
      // The repository removes cloud work items before deleting the project.
      if (cloudConnected) await deleteMioCloudProject(id);
      setProjects(v => v.filter(p => p.id !== id));
      if (seedProjects.some(project => project.id === id)) setDeletedSeedProjects(v => v.includes(id) ? v : [...v, id]);
      const removedSeedEntryIds = seedEntries.filter(entry => entry.projectId === id).map(entry => entry.id);
      setDeletedSeedEntries(v => [...new Set([...v, ...removedSeedEntryIds])]);
      setEntries(v => v.filter(e => e.projectId !== id));
      if (active === id) setActive(projects.find(p => p.id !== id)?.id ?? "");
      setCloudMessage("Projet et éléments associés supprimés.");
    } catch (error) {
      setCloudMessage(error instanceof Error ? error.message : "Suppression du projet impossible.");
    }
  };
  const exportBackup = () => {
    const payload = { format: "genesis-core-mio-backup", version: 1, exportedAt: new Date().toISOString(), projects, entries, active, deletedSeedProjects, deletedSeedEntries };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `mio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { format?: string; version?: number; projects?: unknown; entries?: unknown; deletedSeedProjects?: unknown; deletedSeedEntries?: unknown };
      if (parsed.format !== "genesis-core-mio-backup" || parsed.version !== 1 || !Array.isArray(parsed.projects) || !Array.isArray(parsed.entries)) {
        throw new Error("Format de sauvegarde non reconnu.");
      }
      const importedProjects = parsed.projects.filter((p): p is Project =>
        !!p && typeof p === "object" && typeof (p as Project).id === "string" &&
        typeof (p as Project).name === "string" && typeof (p as Project).description === "string" &&
        typeof (p as Project).createdAt === "string"
      );
      const importedProjectIds = new Set(importedProjects.map(p => p.id));
      const importedEntries = parsed.entries.filter((e): e is Entry =>
        !!e && typeof e === "object" && typeof (e as Entry).id === "string" &&
        importedProjectIds.has((e as Entry).projectId) &&
        ["note", "task", "decision"].includes((e as Entry).kind) &&
        typeof (e as Entry).title === "string" && typeof (e as Entry).body === "string" &&
        typeof (e as Entry).done === "boolean" && typeof (e as Entry).createdAt === "string"
      );
      if (!importedProjects.length) throw new Error("La sauvegarde ne contient aucun projet valide.");
      const projectMap = new Map(projects.map(p => [p.id, p]));
      const existingProjectIds = new Set(projects.map(p => p.id));
      const conflictingProjectIds = new Set(importedProjects.filter(p => existingProjectIds.has(p.id)).map(p => p.id));
      const projectConflicts = conflictingProjectIds.size;
      importedProjects.filter(p => !existingProjectIds.has(p.id)).forEach(p => projectMap.set(p.id, p));
      const validProjectIds = new Set(projectMap.keys());
      const entryMap = new Map(entries.map(e => [e.id, e]));
      const existingEntryIds = new Set(entries.map(e => e.id));
      const importableEntries = importedEntries.filter(e => !conflictingProjectIds.has(e.projectId));
      const entriesSkippedForProjectConflict = importedEntries.length - importableEntries.length;
      const entryConflicts = importableEntries.filter(e => existingEntryIds.has(e.id)).length;
      importableEntries.filter(e => !existingEntryIds.has(e.id)).forEach(e => entryMap.set(e.id, e));
      const mergedProjects = [...projectMap.values()];
      const mergedEntries = [...entryMap.values()].filter(e => validProjectIds.has(e.projectId));
      // Backup tombstones are intentionally ignored: importing a backup may add records,
      // but it must never delete or hide records already present in this workspace.
      setProjects(mergedProjects);
      setEntries(mergedEntries);
      if (!mergedProjects.some(p => p.id === active)) setActive(mergedProjects[0]?.id ?? "");
      alert(`Import terminé : ${importedProjects.length - projectConflicts} nouveau(x) projet(s), ${importableEntries.length - entryConflicts} nouvel(aux) élément(s). Doublons ignorés sans écrasement : ${projectConflicts + entryConflicts}. Éléments laissés dans la sauvegarde car leur projet est en conflit : ${entriesSkippedForProjectConflict}.`);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Impossible de lire cette sauvegarde.");
    }
  };

  function saveAssistantResponseAsTask(content: string) {
    if (!active) {
      setCloudMessage("Sélectionne d'abord un projet GENESIS pour enregistrer cette action.");
      return;
    }
    const firstLine = content.split("\n").map(line => line.replace(/^#+\s*|^[-*]\s*/, "").trim()).find(Boolean) ?? "Plan de travail proposé par Mio";
    const title = (firstLine.length > 92 ? firstLine.slice(0, 89) + "…" : firstLine) || "Plan de travail proposé par Mio";
    const entry: Entry = {
      id: crypto.randomUUID(), projectId: active, kind: "task", title: title.startsWith("Plan Mio") ? title : "Plan Mio — " + title,
      body: content, done: false, createdAt: new Date().toISOString(), confidence: "unverified", source: "Conversation Mio — validation humaine requise", verification: "to_check",
    };
    setEntries(items => [entry, ...items]);
    setCloudMessage(cloudConnected ? "Plan enregistré comme tâche. Synchronisation cloud en cours." : "Plan enregistré localement. Il sera transférable vers le cloud après connexion.");
  }

  function approveAssistantAction(messageIndex: number, actionIndex: number) {
    const message = assistantMessages[messageIndex];
    const action = message?.actions?.[actionIndex];
    if (!message || message.role !== "assistant" || !action || action.saved || !active) return;
    const alreadySaved = entries.some(entry => entry.kind === "task"
      && entry.projectId === active
      && entry.source === "Action proposée par Mio — approuvée explicitement"
      && entry.title === action.title && entry.body === action.description);
    if (alreadySaved) {
      setAssistantMessages(items => items.map((item, index) => index !== messageIndex ? item : {
        ...item,
        actions: item.actions?.map((candidate, index2) => index2 === actionIndex ? { ...candidate, saved: true } : candidate),
      }));
      return;
    }
    const entry: Entry = {
      id: crypto.randomUUID(),
      projectId: active,
      kind: "task",
      title: action.title,
      body: action.description,
      done: false,
      createdAt: new Date().toISOString(),
      confidence: "unverified",
      source: "Action proposée par Mio — approuvée explicitement",
      verification: "to_check",
    };
    setEntries(items => [entry, ...items]);
    setAssistantMessages(items => items.map((item, index) => index !== messageIndex ? item : {
      ...item,
      actions: item.actions?.map((candidate, index2) => index2 === actionIndex ? { ...candidate, saved: true } : candidate),
    }));
    setCloudMessage(cloudConnected ? "Action approuvée et ajoutée aux tâches. Synchronisation cloud en cours." : "Action approuvée et ajoutée localement. Transfert cloud possible après connexion.");
  }

  async function selectConversation(id: string) {
    if (!id || id === activeConversationId || conversationBusy || assistantBusy) return;
    setConversationBusy(true);
    setConversationError("");
    try {
      const projectScope = cloudConnected && active ? "&projectId=" + encodeURIComponent(active) : "";
      const response = await fetch("/api/mio/conversations?id=" + encodeURIComponent(id) + projectScope, { cache: "no-store" });
      const result = await response.json() as { messages?: Array<{ role: "user" | "assistant"; content: string; metadata?: AssistantMessage["metadata"] }>; error?: string };
      if (!response.ok) throw new Error(result.error || "Chargement du fil impossible.");
      setActiveConversationId(id);
      setAssistantMessages((result.messages ?? []).map(message => ({
        role: message.role, content: message.content,
        deliveryStatus: message.role === "user" ? message.metadata?.delivery_status : undefined,
        failureReason: message.role === "user" ? message.metadata?.failure_reason : undefined,
        actions: message.role === "assistant" && Array.isArray(message.metadata?.actions)
          ? message.metadata.actions.map(action => ({
              ...action,
              saved: entries.some(entry => entry.kind === "task"
                && entry.projectId === active
                && entry.source === "Action proposée par Mio — approuvée explicitement"
                && entry.title === action.title && entry.body === action.description),
            })) : undefined
      })));
    } catch (error) {
      setConversationError(error instanceof Error ? error.message : "Chargement du fil impossible.");
    } finally { setConversationBusy(false); }
  }

  async function createConversation() {
    if (!authUser || conversationBusy || assistantBusy) return;
    setConversationBusy(true);
    setConversationError("");
    try {
      const response = await fetch("/api/mio/conversations", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Nouvelle conversation", projectId: cloudConnected ? active : undefined })
      });
      const result = await response.json() as { conversation?: Conversation; error?: string };
      if (!response.ok || !result.conversation) throw new Error(result.error || "Création du fil impossible.");
      setConversations(rows => [result.conversation!, ...rows]);
      setActiveConversationId(result.conversation.id);
      setAssistantMessages([]);
      setAssistantDraft("");
    } catch (error) {
      setConversationError(error instanceof Error ? error.message : "Création du fil impossible.");
    } finally { setConversationBusy(false); }
  }

  async function refreshConversation() {
    if (!authUser || conversationBusy) return;
    setConversationBusy(true);
    setConversationError("");
    try {
      const listParams = new URLSearchParams();
      if (cloudConnected && active) listParams.set("projectId", active);
      const listResponse = await fetch("/api/mio/conversations?" + listParams.toString(), { cache: "no-store" });
      const listResult = await listResponse.json() as { conversations?: Conversation[]; error?: string };
      if (!listResponse.ok) throw new Error(listResult.error || "Historique indisponible.");
      const rows = listResult.conversations ?? [];
      setConversations(rows);
      const selected = rows.find(row => row.id === activeConversationId) ?? rows[0];
      if (!selected) {
        setActiveConversationId("");
        setAssistantMessages([]);
        return;
      }
      const threadParams = new URLSearchParams({ id: selected.id });
      if (cloudConnected && active) threadParams.set("projectId", active);
      const threadResponse = await fetch("/api/mio/conversations?" + threadParams.toString(), { cache: "no-store" });
      const thread = await threadResponse.json() as { messages?: Array<{ role: "user" | "assistant"; content: string; metadata?: AssistantMessage["metadata"] }>; error?: string };
      if (!threadResponse.ok) throw new Error(thread.error || "Relecture du fil impossible.");
      setActiveConversationId(selected.id);
      setAssistantMessages((thread.messages ?? []).map(message => ({
        role: message.role,
        content: message.content,
        deliveryStatus: message.role === "user" ? message.metadata?.delivery_status : undefined,
        failureReason: message.role === "user" ? message.metadata?.failure_reason : undefined,
        actions: message.role === "assistant" && Array.isArray(message.metadata?.actions)
          ? message.metadata.actions.map(action => ({ ...action, saved: false })) : undefined
      })));
    } catch (error) {
      setConversationError(error instanceof Error ? error.message : "Vérification de l'historique impossible.");
    } finally {
      setConversationBusy(false);
    }
  }

  async function sendAssistantMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = assistantDraft.trim();
    if (!message || !authUser || assistantBusy || conversationBusy || assistantSendingRef.current) return;
    assistantSendingRef.current = true;
    const requestId = crypto.randomUUID();
    setAssistantDraft("");
    setAssistantError("");
    setAssistantMessages(items => [...items, { role: "user", content: message, deliveryStatus: "awaiting_assistant" }]);
    setAssistantBusy(true);
    const controller = new AbortController();
    assistantRequestRef.current = controller;
    try {
      const response = await fetch("/api/mio/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          requestId,
          conversationId: activeConversationId || undefined,
          projectId: cloudConnected ? active : undefined,
        }),
        signal: controller.signal,
      });
      const result = await response.json() as { answer?: string; actions?: Array<{ title: string; description: string }>; conversationId?: string; error?: string; context?: Record<string, number> };
      if (controller.signal.aborted) return;
      if (!response.ok || !result.answer) throw new Error(result.error || "Mio n'a pas pu répondre.");
      if (result.conversationId) {
        setActiveConversationId(result.conversationId);
        setConversations(rows => {
          const existing = rows.find(row => row.id === result.conversationId);
          const updated = existing
            ? { ...existing, updated_at: new Date().toISOString() }
            : { id: result.conversationId!, title: message.slice(0, 100), project_id: active || null, status: "active" as const, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
          return [updated, ...rows.filter(row => row.id !== result.conversationId)].sort((a,b) => b.updated_at.localeCompare(a.updated_at));
        });
      }
      setAssistantMessages(items => [...items.map((item, index) => index === items.length - 1 && item.role === "user" ? { ...item, deliveryStatus: "completed" as const, failureReason: undefined } : item), { role: "assistant", content: result.answer!, actions: (result.actions ?? []).slice(0, 5) }]);
    } catch (error) {
      if (!controller.signal.aborted) {
        const reason = error instanceof Error ? error.message : "Connexion à Mio impossible.";
        setAssistantError(reason);
        // A browser/network error does not prove that the server failed: it may
        // already have saved Mio's answer. Keep the turn explicitly uncertain
        // until the user reconciles it with the persisted conversation history.
        setAssistantMessages(items => items.map((item, index) => index === items.length - 1 && item.role === "user"
          ? { ...item, deliveryStatus: "unknown" as const, failureReason: "La réponse n'a pas été confirmée par le navigateur. Vérifie l'état enregistré avant de renvoyer ce message." }
          : item));
      }
    } finally {
      if (assistantRequestRef.current === controller) assistantRequestRef.current = null;
      assistantSendingRef.current = false;
      setAssistantBusy(false);
    }
  }

  if (!authResolved) return <main className="mio-shell"><div className="mio-loading">Initialisation sécurisée de ton espace Mio…</div></main>;

  return <main className="mio-app">
    <aside className="mio-sidebar">
      <a className="mio-brand" href="/"><span className="mio-mark">M</span><span>MIO <small>COMPAGNON</small></span></a>
      <div className="mio-side-label">ESPACE DE TRAVAIL</div>
      <div className="mio-nav active"><BrainCircuit size={17}/> Mio · Compagnon</div>
      <a className="mio-nav" href="/mio/knowledge"><FolderKanban size={17}/> Dossiers & connaissances</a>
      <div className="mio-side-label mio-project-label">PROJETS <button aria-label="Ajouter un projet" onClick={() => document.getElementById("new-project")?.focus()}><Plus size={15}/></button></div>
      {projects.map(p => <button key={p.id} className={"mio-project-link " + (p.id === active ? "selected" : "")} onClick={() => setActive(p.id)}><FolderKanban size={15}/><span>{p.name}</span></button>)}
      <div className="mio-sidebar-bottom"><ShieldCheck size={15}/> Espaces cloisonnés</div>
    </aside>
    <section className="mio-main">
      <header className="mio-topbar"><div><span className="mio-crumb">MIO</span><span className="mio-slash">/</span><strong>Mio Workspace</strong></div><div className="mio-top-actions"><button type="button" onClick={exportBackup} className="mio-backup-btn">Exporter une sauvegarde</button><label className="mio-backup-btn mio-import-btn">Importer<input type="file" accept="application/json,.json" onChange={e => { void importBackup(e.target.files?.[0]); e.currentTarget.value = ""; }}/></label><span className="mio-local"><i/> Données locales</span></div></header>
      <div className="mio-content">
        <section className="mio-panel" style={{marginBottom:22,padding:18}}>
          {!authUser ? <div style={{display:"grid",gap:12,maxWidth:520}}>
            <div className="mio-panel-heading"><div><h2>Connexion à la mémoire Mio</h2><p>Connecte-toi pour accéder à tes dossiers persistants et synchronisés.</p></div><LockKeyhole size={20}/></div>
            <form onSubmit={signIn} style={{display:"grid",gap:10}}>
              <label htmlFor="mio-email">Adresse e-mail</label>
              <input id="mio-email" type="email" autoComplete="username" required value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="Ton adresse e-mail"/>
              <label htmlFor="mio-password">Mot de passe</label>
              <input id="mio-password" type="password" autoComplete="current-password" required value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="Mot de passe"/>
              <button className="mio-primary" disabled={authBusy}>{authBusy ? "Connexion…" : "Se connecter à Mio"}</button>
            </form>
            {authError && <p role="alert" style={{color:"#b42318",margin:0}}>{authError}</p>}
            <p style={{margin:0,fontSize:13}}><a href="/mio/forgot-password">Mot de passe oublié ?</a><br/>Pas encore de compte ? <a href="/signup">Créer un compte Mio</a></p>
          </div> : <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,flexWrap:"wrap"}}>
            <div><div className="mio-eyebrow"><Cloud size={14}/> MÉMOIRE CLOUD · SUPABASE / MIO</div><strong>{authUser.email}</strong><p style={{margin:"5px 0 0",fontSize:13,color:"var(--muted)"}}>{cloudMessage || (cloudBusy ? "Connexion à la base Mio…" : cloudConnected ? "Synchronisation active" : "Compte connecté · transfert initial requis si la base est vide")}</p></div>
            <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
              {(cloudEmpty || localSnapshotAvailable) && <button className="mio-backup-btn" type="button" onClick={compareLocalToCloud} disabled={cloudBusy}><Cloud size={14}/> {cloudBusy ? "Comparaison…" : "Comparer les données locales"}</button>}
              {cloudConnected && <span className="mio-local"><i/> Cloud synchronisé</span>}
              <button className="mio-backup-btn" type="button" onClick={signOut}><LogOut size={14}/> Déconnexion</button>
            </div>
          </div>}
          {authUser && legacyRecoverySnapshots.length > 0 && <div style={{marginTop:14,padding:14,border:"1px solid #e4d7bd",borderRadius:12,background:"#fffaf1"}}>
            <strong>Anciennes données locales non attribuées</strong>
            <p style={{margin:"6px 0 10px",fontSize:13,color:"var(--muted)"}}>Ces archives proviennent de cet appareil et ne sont associées à aucun compte. Elles peuvent avoir été créées sous un autre compte. Rien ne sera importé sans ta prévisualisation puis ta confirmation.</p>
            <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
              <select aria-label="Archive locale à récupérer" value={selectedLegacySnapshotId} onChange={event => setSelectedLegacySnapshotId(event.target.value)} style={{flex:1,minWidth:210}}>
                <option value="">Choisir une archive…</option>
                {legacyRecoverySnapshots.map(snapshot => <option key={snapshot.id} value={snapshot.id}>{snapshot.capturedAt === "legacy" ? "Archive historique" : new Date(snapshot.capturedAt).toLocaleString("fr-FR")} · {snapshot.projects.length} projets · {snapshot.entries.length} éléments</option>)}
              </select>
              <button className="mio-backup-btn" type="button" onClick={() => void previewLegacyRecovery(selectedLegacySnapshotId)} disabled={cloudBusy || !selectedLegacySnapshotId}><Search size={14}/> {cloudBusy ? "Analyse…" : "Prévisualiser la récupération"}</button>
            </div>
          </div>}
          {transferPreview && <div style={{marginTop:16,padding:14,border:"1px solid #dbe4f0",borderRadius:12,background:"#f8faff"}}>
            <strong>Résultat de la comparaison — aucune écriture effectuée</strong>
            <p style={{margin:"8px 0",fontSize:13}}>Projets à ajouter : {transferPreview.projectsToCreate.length} · déjà présents : {transferPreview.projectsAlreadyPresent.length} · conflits : {transferPreview.projectConflicts.length}</p>
            <p style={{margin:"8px 0",fontSize:13}}>Éléments à ajouter : {transferPreview.entriesToCreate.length} · déjà présents : {transferPreview.entriesAlreadyPresent.length} · conflits : {transferPreview.entryConflicts.length}</p>
            {transferPreview.entriesWithMissingProject.length > 0 && <p style={{margin:"8px 0",fontSize:13,color:"#9a5b13"}}>Éléments sans projet compatible : {transferPreview.entriesWithMissingProject.length}</p>}
            {(transferPreview.projectConflicts.length > 0 || transferPreview.entryConflicts.length > 0) && <p style={{margin:"8px 0",fontSize:13,color:"#9a5b13"}}>Les identifiants en conflit seront ignorés. Les contenus cloud ne seront jamais remplacés.</p>}
            <button className="mio-primary" type="button" onClick={transferToCloud} disabled={cloudBusy || (transferPreview.projectsToCreate.length === 0 && transferPreview.entriesToCreate.length === 0)}><Cloud size={14}/> Confirmer l’ajout sans écrasement</button>
          </div>}
        </section>
        <div className="mio-welcome"><div><div className="mio-eyebrow"><Sparkles size={14}/> INTELLIGENCE DE TRAVAIL</div><h1>Bonjour. Je suis <em>Mio.</em></h1><p>Un centre de continuité pour organiser les projets, conserver les décisions et transformer les idées en travail vérifiable.</p></div><div className="mio-orb"><BrainCircuit size={43}/></div></div>
        <section className="mio-panel" style={{marginTop:18,marginBottom:22,padding:18}}>
          <div className="mio-panel-heading"><div><h2>Parler avec Mio</h2><p>Mio consulte les projets, dossiers, tâches, décisions, mémoires et sources privés du compte connecté.</p></div><Sparkles size={19}/></div>
          {!authUser ? <p style={{fontSize:13,color:"var(--muted)"}}>Connecte-toi pour utiliser l’assistant avec ta mémoire privée.</p> : <>
            <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginTop:12}}>
              <select aria-label="Conversation enregistrée" value={activeConversationId} onChange={event => void selectConversation(event.target.value)} disabled={conversationBusy || assistantBusy || conversations.length === 0} style={{flex:1,minWidth:180}}>
                {conversations.length === 0 ? <option value="">Aucune conversation enregistrée</option> : conversations.map(conversation => <option key={conversation.id} value={conversation.id}>{conversation.title}</option>)}
              </select>
              <button type="button" className="mio-secondary" onClick={() => void createConversation()} disabled={conversationBusy || assistantBusy}><Plus size={14}/> Nouvelle conversation</button>
            </div>
            {conversationBusy && <p style={{fontSize:12,color:"var(--muted)",margin:"6px 0"}}>Chargement de l’historique…</p>}
            {conversationError && <p role="alert" style={{fontSize:12,color:"#b42318",margin:"6px 0"}}>{conversationError}</p>}
            <div aria-live="polite" style={{display:"grid",gap:10,maxHeight:320,overflowY:"auto",margin:"14px 0"}}>
              {assistantMessages.length === 0 && <p style={{fontSize:13,color:"var(--muted)",margin:0}}>Tu peux me demander de reprendre un dossier, retrouver une décision, résumer les tâches ouvertes ou préparer la prochaine action.</p>}
              {assistantMessages.map((item,index) => <div key={index} style={{justifySelf:item.role === "user" ? "end" : "stretch",maxWidth:item.role === "user" ? "85%" : "100%",padding:12,borderRadius:12,background:item.role === "user" ? "var(--soft, #eef3fb)" : "#f8fafc",whiteSpace:"pre-wrap",fontSize:14}}><strong style={{display:"block",fontSize:11,marginBottom:5,color:"var(--muted)"}}>{item.role === "user" ? "TOI" : "MIO"}</strong>{item.content}{item.role === "user" && item.deliveryStatus && <div style={{marginTop:7,fontSize:11,color:item.deliveryStatus === "failed" ? "#b42318" : "var(--muted)"}} role={item.deliveryStatus === "failed" ? "alert" : "status"}>{item.deliveryStatus === "awaiting_assistant" ? "En attente de la réponse de Mio…" : item.deliveryStatus === "completed" ? "Réponse enregistrée" : item.deliveryStatus === "unknown" ? "État à confirmer : " + (item.failureReason || "vérifie l'historique avant de renvoyer.") : `Échec de traitement${item.failureReason ? " : " + item.failureReason : "."}`}{item.deliveryStatus === "unknown" && <button type="button" className="mio-secondary" onClick={() => void refreshConversation()} disabled={conversationBusy} style={{marginTop:7}}> {conversationBusy ? "Vérification…" : "Vérifier l'état enregistré"} </button>}</div>}{item.role === "assistant" && item.actions && item.actions.length > 0 && <div style={{marginTop:12,display:"grid",gap:8}}><strong style={{fontSize:12}}>ACTIONS PROPOSÉES — validation requise</strong>{item.actions.map((action,actionIndex) => <div key={actionIndex} style={{padding:10,border:"1px solid var(--border, #dbe2ea)",borderRadius:10,background:"#fff"}}><strong style={{display:"block",fontSize:13}}>{action.title}</strong><p style={{fontSize:12,color:"var(--muted)",margin:"5px 0 9px",whiteSpace:"pre-wrap"}}>{action.description}</p><button type="button" className="mio-secondary" onClick={() => approveAssistantAction(index,actionIndex)} disabled={!current || action.saved}><Check size={14}/> {action.saved ? "Ajoutée aux tâches" : "Approuver et créer la tâche"}</button></div>)}</div>}{item.role === "assistant" && <div style={{marginTop:10}}><button type="button" className="mio-secondary" onClick={() => saveAssistantResponseAsTask(item.content)} disabled={!current}><Plus size={14}/> Enregistrer toute la réponse</button></div>}</div>)}
              {assistantBusy && <p style={{fontSize:13,color:"var(--muted)"}}>Mio consulte la mémoire et prépare sa réponse…</p>}
            </div>
            <form onSubmit={sendAssistantMessage} style={{display:"grid",gridTemplateColumns:"1fr auto",gap:8}}>
              <textarea value={assistantDraft} onChange={event => setAssistantDraft(event.target.value)} rows={2} maxLength={12000} placeholder="Que souhaites-tu reprendre ou faire avancer ?" disabled={assistantBusy} style={{width:"100%",resize:"vertical"}} />
              <button className="mio-primary" type="submit" disabled={!assistantDraft.trim() || assistantBusy}><Sparkles size={15}/> {assistantBusy ? "Réponse…" : "Envoyer"}</button>
            </form>
            {assistantError && <p role="alert" style={{color:"#b42318",fontSize:13,marginBottom:0}}>{assistantError}</p>}
          </>}
        </section>
        <div className="mio-stats"><article><span>Projets</span><strong>{projects.length}</strong><small>Espaces indépendants</small></article><article><span>Éléments suivis</span><strong>{entries.length}</strong><small>Tâches, notes, décisions</small></article><article><span>À accomplir</span><strong>{entries.filter(e => e.kind === "task" && !e.done).length}</strong><small>Tâches ouvertes</small></article></div>
        <section className="mio-panel mio-create-project"><div className="mio-panel-heading"><div><h2>Créer un espace projet</h2><p>Chaque projet possède ses propres éléments.</p></div><FolderKanban size={19}/></div><div className="mio-inline-form"><input id="new-project" value={draftProject} onChange={e => setDraftProject(e.target.value)} onKeyDown={e => e.key === "Enter" && addProject()} placeholder="Nom du nouveau projet"/><button onClick={addProject} disabled={!draftProject.trim()}><Plus size={16}/> Créer l’espace</button></div></section>
        {current ? <section className="mio-work-area">
          <div className="mio-section-head"><div><div className="mio-eyebrow">ESPACE ACTIF</div><h2>{current.name}</h2><p>{current.description}</p></div><button className="mio-delete-project" onClick={() => { if (confirm("Supprimer cet espace et tous ses éléments locaux ?")) removeProject(current.id); }}><Trash2 size={14}/> Supprimer</button></div>
          <section className="mio-resume" aria-labelledby="mio-resume-title">
            <div className="mio-resume-head">
              <div><div className="mio-eyebrow"><PlayCircle size={14}/> POINT DE REPRISE</div><h3 id="mio-resume-title">Reprendre le travail</h3><p>Ce résumé est calculé à partir des éléments réellement enregistrés dans ce projet.</p></div>
              <span className="mio-resume-scope">Projet actif</span>
            </div>
            <div className="mio-resume-grid">
              <article className="mio-resume-card mio-resume-main">
                <span className="mio-resume-label">PROCHAINE ACTION</span>
                {nextTask ? <><strong>{nextTask.title}</strong><p>{nextTask.body || "Aucun détail complémentaire enregistré."}</p><button type="button" onClick={focusTask}>Afficher cette tâche <ArrowRight size={14}/></button></> : <><strong>Aucune tâche ouverte enregistrée</strong><p>Mio ne va pas inventer une prochaine étape. Ajoute une tâche pour définir précisément le prochain travail.</p><button type="button" onClick={focusTask}>Créer la prochaine action <ArrowRight size={14}/></button></>}
              </article>
              <article className="mio-resume-card">
                <span className="mio-resume-label">DERNIÈRE DÉCISION</span>
                {latestDecision ? <><strong>{latestDecision.title}</strong><p>{latestDecision.body || "Décision enregistrée sans détail complémentaire."}</p><small><Clock3 size={12}/> {new Date(latestDecision.createdAt).toLocaleDateString("fr-FR")} · {latestDecision.confidence === "confirmed" ? "Confirmée" : latestDecision.confidence === "probable" ? "Probable" : "À confirmer"}</small></> : <><strong>Aucune décision active</strong><p>Les décisions remplacées restent dans le fil ; Mio ne les présentera plus comme la décision en vigueur.</p></>}
              </article>
              <article className="mio-resume-card mio-resume-progress">
                <span className="mio-resume-label">AVANCEMENT CONSIGNÉ</span>
                <strong>{projectTasks.length ? `${taskProgress}%` : "Non renseigné"}</strong>
                <p>{projectTasks.length ? `${completedTasks} tâche(s) terminée(s) sur ${projectTasks.length}.` : "Aucune tâche n'a encore été enregistrée."}</p>
                {projectTasks.length > 0 && <div className="mio-resume-track"><span style={{width:`${taskProgress}%`}}/></div>}
                {latestUpdate && <small><Clock3 size={12}/> Dernière activité : {new Date(latestUpdate.createdAt).toLocaleDateString("fr-FR")}</small>}
              </article>
            </div>
          </section>
          <div className="mio-toolbar"><div className="mio-search"><Search size={16}/><input id="mio-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Rechercher dans ce projet…"/></div><span>{visible.length} élément(s)</span></div>
          <div className="mio-columns"><div className="mio-panel mio-entry-form"><div className="mio-panel-heading"><div><h3>Ajouter au dossier</h3><p>Capturer une information utile.</p></div><Plus size={18}/></div><div className="mio-kind-tabs">{(["note","task","decision"] as const).map(k => <button key={k} className={kind === k ? "chosen" : ""} onClick={() => setKind(k)}>{k === "note" ? "Note" : k === "task" ? "Tâche" : "Décision"}</button>)}</div><label>Titre</label><input id="mio-draft-title" value={draftTitle} onChange={e => setDraftTitle(e.target.value)} placeholder="Un titre clair"/><label>Contexte / détails</label><textarea value={draftBody} onChange={e => setDraftBody(e.target.value)} rows={4} placeholder="Contexte, éléments utiles, prochaine étape…"/><label>Source / référence (facultatif)</label><input value={draftSource} onChange={e => setDraftSource(e.target.value)} placeholder="Conversation, fichier, décision ou URL"/><label>Niveau de confiance</label><select value={draftConfidence} onChange={e => setDraftConfidence(e.target.value as Entry["confidence"])}><option value="confirmed">Confirmé</option><option value="probable">Probable</option><option value="unverified">Non vérifié</option></select><label>État de vérification</label><select value={draftVerification} onChange={e => setDraftVerification(e.target.value as Entry["verification"])}><option value="verified">Vérifié</option><option value="to_check">À vérifier</option><option value="not_applicable">Non applicable</option></select><button className="mio-primary" onClick={addEntry} disabled={!draftTitle.trim()}>Enregistrer</button></div>
          <div className="mio-panel mio-list-panel"><div className="mio-panel-heading"><div><h3>Fil de travail</h3><p>Les informations de ce projet uniquement.</p></div><Activity size={18}/></div>{visible.length ? <div className="mio-entry-list">{visible.map(e => <article className="mio-entry" key={e.id}><div className={"mio-entry-type " + e.kind}>{e.kind === "note" ? "NOTE" : e.kind === "task" ? "TÂCHE" : "DÉCISION"}</div><div className="mio-entry-copy"><strong className={e.done ? "completed" : ""}>{e.title}</strong>{e.body && <p>{e.body}</p>}{e.kind === "decision" && <div className="mio-entry-meta"><span>{(e.decisionStatus ?? "active") === "superseded" ? "Décision remplacée" : "Décision en vigueur"}</span></div>}{(e.confidence || e.verification || e.source) && <div className="mio-entry-meta"><span>{e.confidence === "confirmed" ? "Confiance : confirmée" : e.confidence === "probable" ? "Confiance : probable" : "Confiance : non vérifiée"}</span><span>{e.verification === "verified" ? "Vérifié" : e.verification === "not_applicable" ? "Sans vérification requise" : "À vérifier"}</span>{e.source && <span>Source : {e.source}</span>}</div>}<small>{new Date(e.createdAt).toLocaleString("fr-FR")}</small></div>{e.kind === "task" && <button className="mio-icon-btn" title="Changer le statut" onClick={() => toggleTask(e.id)}><Check size={16}/></button>}{e.kind === "decision" && (e.decisionStatus ?? "active") === "active" && <button className="mio-icon-btn" title="Marquer comme remplacée" onClick={() => supersedeDecision(e.id)}>Remplacer</button>}<button className="mio-icon-btn danger" title="Supprimer" onClick={() => removeEntry(e.id)}><Trash2 size={15}/></button></article>)}</div> : <div className="mio-empty"><CircleHelp size={25}/><strong>Aucun élément pour le moment</strong><span>Ajoute une note, une tâche ou une décision pour commencer.</span></div>}</div></div>
        </section> : <section className="mio-empty mio-no-project"><FolderKanban size={28}/><strong>Ton espace de travail commence ici.</strong><span>Crée un projet pour que Mio puisse organiser ses dossiers et ses décisions.</span></section>}
        <footer className="mio-footer"><span>MIO · COMPAGNON DE TRAVAIL</span><span>{cloudConnected ? "Mémoire synchronisée dans ton espace Mio." : authUser ? (cloudEmpty ? "Mémoire cloud prête · transfert initial non effectué." : "Connexion cloud établie · synchronisation à vérifier.") : "Mode local · connecte-toi pour accéder à la mémoire cloud."}</span></footer>
      </div>
    </section>
  </main>;
}

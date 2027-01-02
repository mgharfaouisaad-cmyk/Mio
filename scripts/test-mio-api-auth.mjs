import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isMioSameOriginMutation, readMioJsonBody } from "../src/lib/mio/request-guards.mjs";
import { reconcileMioConversationHistory } from "../src/lib/mio/conversation-history.mjs";

const root = new URL("../src/app/api/mio/", import.meta.url);
const protectedRoutes = [
  { path: "assist/route.ts", methods: ["POST"] },
  { path: "conversations/route.ts", methods: ["GET", "POST"] },
  { path: "documents/extract/route.ts", methods: ["POST"] },
  { path: "documents/file/route.ts", methods: ["POST", "GET", "DELETE"] },
];

for (const route of protectedRoutes) {
  const source = await readFile(new URL(route.path, root), "utf8");
  assert.match(source, /getSupabaseServerClient/, route.path + " must use the Mio server client");
  assert.ok(source.includes("isMioSameOriginMutation(request)"), route.path + " must reject cross-origin mutations");
  assert.match(source, /readMioJsonBody/, route.path + " must enforce a bounded JSON body read");
  assert.equal(source.includes("request.json()"), false, route.path + " must not parse an unbounded request body");
  assert.match(source, /supabase\.auth\.getUser\(\)/, route.path + " must validate the Supabase user on the server");
  if (route.path === "documents/file/route.ts") {
    assert.match(source, /if \(error \|\| !user\)[\s\S]{0,220}status: 401/, "document file helper must reject missing or invalid sessions before protected work");
  } else {
    assert.match(source, /if\s*\(authError\s*\|\|\s*!user\)[\s\S]{0,180}status:\s*401/, route.path + " must reject missing or invalid sessions before protected work");
  }
  for (const method of route.methods) {
    assert.match(source, new RegExp("export async function " + method + "\\("), route.path + " must expose the expected " + method + " handler");
  }
}

const conversationsApi = await readFile(new URL("conversations/route.ts", root), "utf8");
assert.match(conversationsApi, /\.eq\(["']owner_id["'],\s*user\.id\)/, "conversation listing and lookup must be scoped to the authenticated owner");
assert.match(conversationsApi, /conversation\.project_id !== expectedProjectId/, "thread reads must reject a mismatched active project");
assert.match(conversationsApi, /\.eq\(["']conversation_id["'],\s*conversationId\)[\s\S]{0,120}\.eq\(["']owner_id["'],\s*user\.id\)/, "message history must be scoped to both thread and owner");
assert.match(conversationsApi, /\.eq\(["']id["'],\s*projectId\)\.eq\(["']owner_id["'],\s*user\.id\)/, "new conversation creation must verify project ownership");

const conversationIdempotencyMigration = await readFile(new URL("../supabase/mio/migrations/0004_mio_request_idempotency.sql", import.meta.url), "utf8");
assert.match(conversationIdempotencyMigration, /create unique index if not exists mio_conversation_messages_request_id_uidx/, "request IDs must be protected by a database uniqueness constraint");
assert.match(conversationIdempotencyMigration, /on mio\.conversation_messages \(owner_id, \(metadata ->> 'request_id'\)\)/, "request idempotency must be isolated by owner");
assert.match(conversationIdempotencyMigration, /where role = 'user' and metadata \? 'request_id'/, "idempotency must apply only to user turns carrying a request ID");

const assistApi = await readFile(new URL("assist/route.ts", root), "utf8");
assert.match(assistApi, /\.eq\(["']conversation_id["'],\s*conversation\.id\)\.eq\(["']owner_id["'],\s*user\.id\)/, "assistant context history must be scoped to the owned conversation");
assert.match(assistApi, /conversation\.project_id !== requestedProjectId/, "assistant requests must match the conversation's project scope");
assert.match(assistApi, /\.eq\(["']project_id["'],\s*contextProjectId\)\.eq\(["']owner_id["'],\s*user\.id\)/, "project memory retrieval must enforce project and owner scope");
assert.match(assistApi, /contains\("metadata", \{ request_id: requestId \}\)/, "assistant retries must look up the existing owner-scoped request id");
assert.match(assistApi, /const \{ error \} = await db\.from\("conversation_messages"\)\.update\(\{ metadata \}\)[\s\S]{0,160}return !error;/, "delivery status updates must surface persistence failures");
assert.match(assistApi, /if \(!\(await markUserMessage\("completed"\)\)\)/, "the API must not report success when the completed state was not persisted");
assert.match(assistApi, /in_reply_to_message_id: savedUserMessage\.id/, "assistant replies must be linked to the exact durable user turn");

const connection = await readFile(new URL("connection/route.ts", root), "utf8");
assert.match(connection, /authenticated:\s*false/, "the public connection probe must explicitly report an unauthenticated state");
assert.doesNotMatch(connection, /user\.id|user\.email|service_role|SUPABASE_SERVICE_ROLE_KEY/i, "the public connection probe must not expose identity or privileged credentials");

const serverClient = await readFile(new URL("../src/lib/supabase/server.ts", import.meta.url), "utf8");
assert.match(serverClient, /db:\s*\{\s*schema:\s*"mio"\s*\}/, "the server client must default to the isolated Mio schema");
assert.doesNotMatch(serverClient, /SERVICE_ROLE|service_role|SUPABASE_SERVICE_ROLE_KEY/i, "the Mio server client must not embed a service-role credential");


const browserRepository = await readFile(new URL("../src/lib/mio/repository.ts", import.meta.url), "utf8");
assert.match(browserRepository, /fetch\("\/api\/mio\/workspace/, "project and task persistence must use the same-origin server API");
assert.doesNotMatch(browserRepository, /getSupabaseBrowserClient|\.schema\(["']mio["']\)|\.from\(["'](?:projects|work_items)["']\)/, "browser repository must not access Mio database tables directly");
assert.match(browserRepository, /credentials:\s*["']same-origin["']/, "workspace API calls must use same-origin credentials");

const workspaceApi = await readFile(new URL("workspace/route.ts", root), "utf8");
assert.match(workspaceApi, /supabase\.auth\.getUser\(\)/, "workspace API must validate the user on the server");
assert.match(workspaceApi, /\.eq\(["']owner_id["'],\s*user\.id\)/, "workspace API reads and mutations must be owner-scoped");
assert.match(workspaceApi, /isMioSameOriginMutation\(request\)/, "workspace API mutations must reject cross-origin requests");
assert.match(workspaceApi, /readMioJsonBody/, "workspace API must enforce bounded JSON parsing");
assert.match(workspaceApi, /current\.updated_at/, "workspace API must use optimistic concurrency checks");
assert.match(workspaceApi, /export async function DELETE/, "workspace API must expose protected delete operations");
assert.doesNotMatch(workspaceApi, /SUPABASE_SERVICE_ROLE_KEY|service_role/i, "workspace API must not use a service-role credential");

const knowledgeApi = await readFile(new URL("knowledge/route.ts", root), "utf8");
assert.match(knowledgeApi, /supabase\.auth\.getUser\(\)/, "knowledge API must authenticate on the server");
assert.match(knowledgeApi, /\.eq\(["\x27]owner_id["\x27],\s*user\.id\)/, "knowledge API queries must be owner-scoped");
assert.match(knowledgeApi, /from\(["\x27](?:dossiers|memories|sources|documents|work_items|activity)["\x27]\)/, "knowledge API must read the private knowledge resources");
assert.doesNotMatch(knowledgeApi, /SERVICE_ROLE|service_role/i, "knowledge API must not use a privileged service role");
const knowledgeComponent = await readFile(new URL("../src/components/mio/knowledge-workspace.tsx", import.meta.url), "utf8");
assert.ok(knowledgeComponent.includes('fetch("/api/mio/knowledge"'), "knowledge workspace reads must use the same-origin server API");
assert.match(knowledgeComponent, /client\.auth\.onAuthStateChange/, "knowledge workspace must use Supabase's initial session event");
assert.doesNotMatch(knowledgeComponent, /client\.auth\.getUser\(/, "knowledge workspace must not race INITIAL_SESSION with a separate user lookup");
assert.doesNotMatch(knowledgeComponent.slice(knowledgeComponent.indexOf("const load = useCallback"), knowledgeComponent.indexOf("  }, [userId, projectId, selectedDossierId]);")), /\.from\(/, "knowledge workspace load must not query Supabase tables in the browser");
const clearPrivateStart = knowledgeComponent.indexOf("const clearPrivateData = useCallback");
const clearPrivateEnd = knowledgeComponent.indexOf("const load = useCallback", clearPrivateStart);
const clearPrivateBody = knowledgeComponent.slice(clearPrivateStart, clearPrivateEnd);
assert.match(clearPrivateBody, /loadGenerationRef\.current \+= 1/, "account changes must invalidate pending knowledge loads");
assert.match(clearPrivateBody, /setProjects\(\[\]\)[\s\S]*setDossiers\(\[\]\)[\s\S]*setMemories\(\[\]\)[\s\S]*setSources\(\[\]\)[\s\S]*setDocuments\(\[\]\)[\s\S]*setWorkItems\(\[\]\)[\s\S]*setActivity\(\[\]\)/, "account changes must clear every private knowledge collection");
assert.match(knowledgeComponent, /if \(result\.userId !== userId\)/, "knowledge responses must match the currently authenticated owner");

assert.match(knowledgeApi, /export async function POST\(request: Request\)/, "knowledge writes must be handled by an API route");
assert.match(knowledgeApi, /isMioSameOriginMutation\(request\)/, "knowledge writes must enforce same-origin checks");
assert.match(knowledgeApi, /readMioJsonBody<KnowledgeMutation>/, "knowledge writes must parse bounded JSON");
assert.match(knowledgeApi, /const allowed = \[.*delete_source/s, "knowledge API must use an explicit mutation allowlist");
assert.match(knowledgeApi, /\.eq\(["\x27]owner_id["\x27],\s*user\.id\)/, "knowledge mutations must scope rows to the authenticated owner");
assert.match(knowledgeApi, /let activityProjectId = projectId/, "activity project scope must be server-controlled");
assert.match(knowledgeApi, /select\(["']id,project_id["']\).*\.eq\(["']owner_id["'],\s*user\.id\).*maybeSingle\(\)/s, "updates and deletes must load the owned record's real project scope before mutation");
assert.match(knowledgeApi, /activityProjectId = existing\.project_id/, "activity must use the persisted record project, not caller-supplied projectId");
assert.match(knowledgeApi, /project_id: activityProjectId/, "activity records must use the server-derived project scope");

assert.match(knowledgeApi, /if \(!validText\(body\.content, 20000\)\)[\s\S]*Le contenu de la mémoire est obligatoire/, "new memories must reject empty or whitespace-only content at the server boundary");
assert.match(knowledgeApi, /\.eq\(["']id["'],\s*sourceId\)\.eq\(["']owner_id["'],\s*user\.id\)/, "memory source references must belong to the authenticated owner");
assert.match(knowledgeApi, /data\.project_id !== projectId/, "memory source references must not cross project boundaries");
assert.match(knowledgeApi, /\.eq\(["']id["'],\s*body\.id\)\.eq\(["']owner_id["'],\s*user\.id\)/, "knowledge updates and deletes must remain owner-scoped");


const knowledgeWrites = ["addDossier", "addMemory", "addSource", "supersedeMemory", "removeRecord", "editRecord"];
for (const name of knowledgeWrites) {
  const start = knowledgeComponent.indexOf("async function " + name + "(");
  const next = knowledgeComponent.indexOf("\n  async function ", start + 1);
  assert.ok(start >= 0 && next > start, "knowledge mutation handler exists: " + name);
  const body = knowledgeComponent.slice(start, next);
  assert.match(body, /mutateKnowledge\(/, name + " must call the server API");
  if (name !== "removeRecord") assert.doesNotMatch(body, /\.from\(/, name + " must not write directly to Supabase from the browser");
}

const documentFileApi = await readFile(new URL("../src/app/api/mio/documents/file/route.ts", import.meta.url), "utf8");
assert.match(documentFileApi, /export async function POST\(request: Request\)/, "document uploads must use a server API");
assert.match(documentFileApi, /body\.action === "prepare"/, "document upload must begin with a server-authorized upload ticket");
assert.match(documentFileApi, /createSignedUploadUrl\(path, \{ upsert: false \}\)/, "Storage uploads must use a scoped, non-overwriting signed grant");
assert.match(documentFileApi, /body\.action !== "finalize"/, "document metadata must be finalized by the authenticated server");
assert.match(documentFileApi, /safeStoragePath\(body\.path, user\.id, projectId\)/, "finalization must enforce owner and project-prefixed paths");
assert.match(documentFileApi, /createSignedUrl\(document\.storage_path, 60\)/, "signed download URLs must be short-lived and server-issued");
assert.match(documentFileApi, /export async function DELETE\(request: Request\)/, "document deletion must use a server API");
assert.match(documentFileApi, /\.eq\(["\x27]owner_id["\x27],\s*user\.id\)/, "document operations must scope metadata to the authenticated owner");
assert.match(documentFileApi, /body\.action === "abort"[\s\S]*?\.from\(["\x27]documents["\x27]\)[\s\S]*?\.eq\(["\x27]storage_path["\x27],\s*body\.path\)[\s\S]*?if \(registeredDocument\)[\s\S]*?\.storage\.from\(BUCKET\)\.remove/, "abort cleanup must refuse to remove a Storage object already registered to a Mio document");
assert.ok(documentFileApi.indexOf('.eq("storage_path", body.path)') < documentFileApi.indexOf(".storage.from(BUCKET).remove([body.path as string])"), "registered-document lookup must happen before temporary Storage cleanup");
assert.match(documentFileApi, /const \{ data: existingDocument, error: existingDocumentError \}[\s\S]*?\.eq\(["\x27]storage_path["\x27],\s*path\)[\s\S]*?if \(existingDocument\)[\s\S]*?alreadyFinalized: true/, "document finalization must return an existing matching document on retries");
assert.ok(documentFileApi.indexOf(".eq(\"storage_path\", path)") < documentFileApi.indexOf('.from("sources").insert('), "idempotency lookup must happen before creating a source record");

const knowledgeUpload = await readFile(new URL("../src/components/mio/knowledge-workspace.tsx", import.meta.url), "utf8");
const uploadStart = knowledgeUpload.indexOf("async function uploadDocument(");
const uploadEnd = knowledgeUpload.indexOf("\n  async function extractDocument(", uploadStart);
const uploadBody = knowledgeUpload.slice(uploadStart, uploadEnd);
assert.match(uploadBody, /let finalizeStarted = false/, "upload flow must track when finalization may be in flight");
assert.ok(uploadBody.indexOf("finalizeStarted = true") < uploadBody.indexOf('body: JSON.stringify({ action: "finalize"'), "finalization must be marked before dispatch");
assert.match(uploadBody, /if \(uploadPath && !finalizeStarted\)[\s\S]*action: "abort"/, "abort cleanup is allowed only before finalization starts");
assert.match(uploadBody, /else if \(uploadPath && finalizeStarted\)[\s\S]*Résultat de la finalisation incertain/, "ambiguous finalization must preserve the object and report uncertainty");
for (const name of ["uploadDocument", "openDocument"]) {
  const start = knowledgeComponent.indexOf("async function " + name + "(");
  const next = knowledgeComponent.indexOf("\n  async function ", start + 1);
  const body = knowledgeComponent.slice(start, next);
  if (name === "uploadDocument") assert.match(body, /uploadToSignedUrl\(/, "browser uploads must use a server-issued one-time token");
  assert.doesNotMatch(body, /storage\.from\([^)]*\)\.upload\(/, name + " must not perform unrestricted browser uploads");
}
const removeStart = knowledgeComponent.indexOf("async function removeRecord(");
const removeEnd = knowledgeComponent.indexOf("\n  async function ", removeStart + 1);
assert.doesNotMatch(knowledgeComponent.slice(removeStart, removeEnd), /storage\.from\(|db\.from\(["\x27]documents/, "document deletion must use the server API");

const workspacePage = await readFile(new URL("../src/app/mio/page.tsx", import.meta.url), "utf8");
assert.match(workspacePage, /client\.auth\.onAuthStateChange/, "workspace account changes must invalidate previous private state");
assert.doesNotMatch(workspacePage, /client\.auth\.getUser\(/, "workspace must not race INITIAL_SESSION with a separate user lookup");
assert.match(workspacePage, /INITIAL_SESSION is the sole initial identity authority/, "workspace must wait for the authoritative initial session event before revealing local data");
assert.match(workspacePage, /if \(previousUserId !== nextUserId\)/, "every account identity transition, including logout and first login, must reset the visible workspace");
const identityHandlerStart = workspacePage.indexOf("const applyIdentity =");
const identityHandlerEnd = workspacePage.indexOf("const { data: listener }", identityHandlerStart);
assert.doesNotMatch(workspacePage.slice(identityHandlerStart, identityHandlerEnd), /if \(!user\) \{/, "initial signed-out session must preserve anonymous local drafts; only a real identity transition clears private state");
assert.match(workspacePage, /if \(previousUserId !== nextUserId\) \{[\s\S]*setProjects\(seedProjects\)[\s\S]*setEntries\(seedEntries\)/, "a real identity transition must clear the previous workspace");
assert.doesNotMatch(workspacePage.slice(identityHandlerStart, identityHandlerEnd), /localStorage\.setItem\(STORE/, "initial signed-out auth resolution must not overwrite anonymous drafts");
assert.doesNotMatch(workspacePage, /const raw = previousUserId \? localStorage\.getItem\(preservedLocalStoreKey\(previousUserId\)\)/, "logout must not restore a private account backup into the shared workspace");
assert.doesNotMatch(workspacePage.slice(workspacePage.indexOf("async function signOut()"), workspacePage.indexOf("// Legacy seed IDs")), /localStorage\.getItem\(preservedLocalStoreKey/, "sign-out handler must never read a private account backup into anonymous UI state");
assert.match(workspacePage, /setLocalSnapshotAvailable\(Boolean\(nextUserId && localStorage\.getItem\(preservedLocalStoreKey\(nextUserId\)\)\)\)/, "a preserved backup must be surfaced only for the matching signed-in account");
assert.match(workspacePage, /if \(ready && authResolved && !authUser\) localStorage\.setItem\(STORE/, "shared local storage may only be written in anonymous mode after auth resolution");
assert.match(workspacePage, /mio-legacy-unassigned-workspace-v1/, "legacy shared workspace must be quarantined when an account signs in");
const localWorkspaceHelper = await readFile(new URL("../src/lib/mio/local-workspace.mjs", import.meta.url), "utf8");
assert.match(localWorkspaceHelper, /snapshots\.slice\(-10\)/, "repeated anonymous drafts must be retained in a bounded recovery archive");
assert.match(localWorkspaceHelper, /snapshot\.workspace === workspaceRaw/, "identical legacy snapshots must not be duplicated in the recovery archive");
assert.match(workspacePage, /previewLegacyRecovery\(/, "legacy data must require an explicit preview before recovery");
assert.match(workspacePage, /claimLegacyWorkspaceSnapshot\(/, "recovered legacy data must be claimed by the authenticated account after transfer");
assert.match(workspacePage, /const recoveryComplete = result\.projectConflicts === 0[\s\S]*result\.entryConflicts === 0[\s\S]*result\.entriesWithMissingProject === 0/, "legacy archive can only be claimed after a conflict-free transfer");
assert.match(workspacePage, /if \(legacyRecoverySource && ownerId && recoveryComplete\)/, "unresolved recovery conflicts must keep the archive available");


assert.match(workspacePage, /if \(!authResolved\) return <main className="mio-shell">/, "workspace UI must remain hidden until authentication has resolved");
assert.doesNotMatch(workspacePage, /localStorage\.getItem\(STORE\)[\s\S]{0,300}preserveKey/, "anonymous shared drafts must never be copied into an account backup");

assert.match(workspacePage, /signInWithPassword/, "the existing Auth rollback path must remain available until private-session migration is proven");

console.log("Mio API authentication and browser data-boundary regression tests passed.");


const previewEnv = { NODE_ENV: "production", VERCEL_URL: "mio-preview.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "genesis.1saz.com" };
const makeMutation = (origin, fetchSite = "same-origin") => new Request("https://mio-preview.vercel.app/api/mio/assist", {
  method: "POST", headers: { ...(origin ? { origin } : {}), "sec-fetch-site": fetchSite, "content-type": "application/json" }, body: "{}",
});
assert.equal(isMioSameOriginMutation(makeMutation("https://mio-preview.vercel.app"), previewEnv), true);
assert.equal(isMioSameOriginMutation(makeMutation("https://attacker.example", "cross-site"), previewEnv), false);
assert.equal(isMioSameOriginMutation(makeMutation(null), previewEnv), false);
assert.equal(isMioSameOriginMutation(makeMutation("https://genesis.1saz.com"), previewEnv), false, "Origin must match the actual request host");
assert.equal(isMioSameOriginMutation(makeMutation("https://mio-preview.vercel.app", "cross-site"), previewEnv), false);

const validBody = await readMioJsonBody(new Request("https://mio-preview.vercel.app/api/mio/conversations", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "Test" }),
}), 1024);
assert.equal(validBody.ok, true);
assert.equal(validBody.value.title, "Test");

const oversizedBody = await readMioJsonBody(new Request("https://mio-preview.vercel.app/api/mio/conversations", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "x".repeat(2048) }),
}), 1024);
assert.equal(oversizedBody.ok, false);
assert.equal(oversizedBody.status, 413);

const misleadingLength = await readMioJsonBody(new Request("https://mio-preview.vercel.app/api/mio/conversations", {
  method: "POST", headers: { "content-type": "application/json", "content-length": "1" }, body: JSON.stringify({ title: "x".repeat(2048) }),
}), 1024);
assert.equal(misleadingLength.ok, false, "stream size must be enforced even when Content-Length understates it");
assert.equal(misleadingLength.status, 413);

const invalidJson = await readMioJsonBody(new Request("https://mio-preview.vercel.app/api/mio/conversations", {
  method: "POST", headers: { "content-type": "application/json" }, body: "{",
}), 1024);
assert.equal(invalidJson.ok, false);

const wrongContentType = await readMioJsonBody(new Request("https://mio-preview.vercel.app/api/mio/conversations", {
  method: "POST", headers: { "content-type": "text/plain" }, body: "{}",
}), 1024);
assert.equal(wrongContentType.ok, false);
assert.equal(wrongContentType.status, 415);

console.log("Mio same-origin mutation and bounded JSON body regression tests passed.");



const documentExtractApi = await readFile(new URL("documents/extract/route.ts", root), "utf8");
assert.match(documentExtractApi, /pathParts\.length !== 3[\s\S]*pathParts\[0\] !== user\.id[\s\S]*pathParts\[1\] !== expectedFolder/, "document extraction must enforce the complete owner/project storage path");
assert.match(documentExtractApi, /\^\[0-9a-f-\]\{36\}-\[A-Za-z0-9\._-\]\{1,140\}\$/, "document extraction must reject arbitrary object names outside the upload path contract");
assert.match(documentExtractApi, /blob\.size !== size/, "document extraction must compare actual object size with the registered document size");
assert.match(documentExtractApi, /blob\.type && blob\.type !== expectedMime/, "document extraction must reject a mismatched stored MIME type when Storage provides it");

assert.match(documentExtractApi, /activityLogged: !activityError[\s\S]*status: activityError \? 207 : 200/, "document extraction must disclose when its audit event could not be persisted");
assert.match(documentExtractApi, /failureStateError[\s\S]*status: 503[\s\S]*failureStatePersisted: true/, "document extraction must not claim a durable failure state when the database update failed");


const documentApi = await readFile(new URL("documents/file/route.ts", root), "utf8");
assert.match(documentApi, /createSignedUploadUrl\(path,\s*\{\s*upsert:\s*false\s*\}\)/, "document upload must use a one-time signed token without overwrite");
assert.match(documentApi, /MAX_FILE_SIZE = 10 \* 1024 \* 1024/, "document upload must enforce the 10 MiB limit on the server");
assert.match(documentApi, /body\.mimeType !== expectedMime/, "document upload must validate the declared MIME type against its extension");
assert.match(documentApi, /parts\[0\] !== ownerId/, "document storage paths must be bound to the authenticated owner");
assert.match(documentApi, /parts\[1\] === \(projectId \|\| "unassigned"\)/, "document storage paths must be bound to the expected project folder");
assert.match(documentApi, /\.eq\(["']owner_id["'],\s*user\.id\)[\s\S]{0,100}\.eq\(["']storage_path["'],\s*path\)/, "finalization retries must look up an existing document within the authenticated owner");
assert.match(documentApi, /alreadyFinalized:\s*true/, "a lost finalize response must be safely retryable without duplicate metadata");
assert.match(documentApi, /sourceCleanupError[\s\S]*sourceCleanupCompleted: !sourceCleanupError[\s\S]*temporaryFileCleanupRequired: true/, "document finalization must disclose whether the compensating source cleanup succeeded");
assert.match(documentApi, /registeredDocument[\s\S]*if \(registeredDocument\)[\s\S]*status:\s*409[\s\S]*storage\.from\(BUCKET\)\.remove/, "abort must refuse to remove a file already registered as a document");
assert.match(documentApi, /createSignedUrl\(document\.storage_path,\s*60\)/, "document downloads must use short-lived signed URLs");
assert.match(documentApi, /\.eq\(["']id["'],\s*parsed\.value\.id\)\.eq\(["']owner_id["'],\s*user\.id\)/, "document deletion must only select a document owned by the authenticated user");
assert.match(documentApi, /if \(storageError\)[\s\S]{0,140}Fichier privé non supprimé ; sa fiche est conservée/, "failed storage deletion must preserve the document metadata row");
assert.match(documentApi, /if \(rowError\)[\s\S]{0,140}Storage supprimé ; nettoyage de sa fiche à terminer/, "metadata deletion failures must be reported distinctly after storage removal");

const documentKnowledgeComponent = await readFile(new URL("../src/components/mio/knowledge-workspace.tsx", import.meta.url), "utf8");
const docLifecycleUploadStart = documentKnowledgeComponent.indexOf("let finalizeStarted = false");
const docLifecycleUploadEnd = documentKnowledgeComponent.indexOf("async function", docLifecycleUploadStart + 20);
const docLifecycleUploadFlow = documentKnowledgeComponent.slice(docLifecycleUploadStart, docLifecycleUploadEnd > docLifecycleUploadStart ? docLifecycleUploadEnd : docLifecycleUploadStart + 7000);
assert.ok(docLifecycleUploadStart >= 0, "document upload must track whether finalization has started");
const docLifecycleFinalizeFlagIndex = docLifecycleUploadFlow.indexOf("finalizeStarted = true");
const docLifecycleFinalizeRequestIndex = docLifecycleUploadFlow.indexOf('fetch("/api/mio/documents/file"', docLifecycleFinalizeFlagIndex);
assert.ok(docLifecycleFinalizeFlagIndex >= 0 && docLifecycleFinalizeRequestIndex > docLifecycleFinalizeFlagIndex, "the client must mark finalization before sending the finalize request");
assert.match(docLifecycleUploadFlow, /if \(uploadPath && !finalizeStarted\)/, "the client must not race a possibly successful finalization with abort cleanup");


const idempotencyMigration = await readFile(new URL("../supabase/mio/migrations/0004_mio_request_idempotency.sql", import.meta.url), "utf8");
assert.ok(idempotencyMigration.includes("create unique index if not exists mio_conversation_messages_request_id_uidx") && idempotencyMigration.includes("on mio.conversation_messages (owner_id, (metadata ->> 'request_id'))") && idempotencyMigration.includes("where role = 'user' and metadata ? 'request_id'"), "request IDs must be unique per owner at the database boundary");

const historyFixture = [
  { id: "u1", role: "user", created_at: "2027-01-02T10:00:00.000Z", metadata: { request_id: "r1", delivery_status: "awaiting_assistant" } },
  { id: "u2", role: "user", created_at: "2027-01-02T10:01:00.000Z", metadata: { request_id: "r2", delivery_status: "awaiting_assistant" } },
  { id: "a2", role: "assistant", created_at: "2027-01-02T10:01:01.000Z", metadata: { in_reply_to_message_id: "u2" } },
];
const reconciled = reconcileMioConversationHistory([...historyFixture].reverse(), Date.parse("2027-01-02T10:04:00.000Z"));
assert.equal(reconciled[0].metadata.delivery_status, "failed", "an interrupted user turn must be marked failed in the reconstructed view");
assert.equal(reconciled[1].metadata.delivery_status, "completed", "a durable assistant reply must reconcile its user turn as completed");
assert.equal(reconciled[2].id, "a2", "history must be restored to chronological order");
const unchangedRecent = reconcileMioConversationHistory([{ id: "u3", role: "user", created_at: "2027-01-02T10:03:30.000Z", metadata: { delivery_status: "awaiting_assistant" } }], Date.parse("2027-01-02T10:04:00.000Z"));
assert.equal(unchangedRecent[0].metadata.delivery_status, "awaiting_assistant", "recent in-flight turns must not be prematurely marked failed");

console.log("Mio conversation idempotency and recovery regression tests passed.");
console.log("Mio document lifecycle boundary regression tests passed.");

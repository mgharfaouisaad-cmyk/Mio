import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../src/app/api/mio/", import.meta.url);
const protectedRoutes = [
  { path: "assist/route.ts", methods: ["POST"] },
  { path: "conversations/route.ts", methods: ["GET", "POST"] },
  { path: "documents/extract/route.ts", methods: ["POST"] },
];

for (const route of protectedRoutes) {
  const source = await readFile(new URL(route.path, root), "utf8");
  assert.match(source, /getSupabaseServerClient/, route.path + " must use the Mio server client");
  assert.match(source, /supabase\.auth\.getUser\(\)/, route.path + " must validate the Supabase user on the server");
  assert.match(source, /if\s*\(authError\s*\|\|\s*!user\)[\s\S]{0,180}status:\s*401/, route.path + " must reject missing or invalid sessions before protected work");
  for (const method of route.methods) {
    assert.match(source, new RegExp("export async function " + method + "\\("), route.path + " must expose the expected " + method + " handler");
  }
}

const connection = await readFile(new URL("connection/route.ts", root), "utf8");
assert.match(connection, /authenticated:\s*false/, "the public connection probe must explicitly report an unauthenticated state");
assert.doesNotMatch(connection, /user\.id|user\.email|service_role|SUPABASE_SERVICE_ROLE_KEY/i, "the public connection probe must not expose identity or privileged credentials");

const serverClient = await readFile(new URL("../src/lib/supabase/server.ts", import.meta.url), "utf8");
assert.match(serverClient, /db:\s*\{\s*schema:\s*"mio"\s*\}/, "the server client must default to the isolated Mio schema");
assert.doesNotMatch(serverClient, /SERVICE_ROLE|service_role|SUPABASE_SERVICE_ROLE_KEY/i, "the Mio server client must not embed a service-role credential");


const browserRepository = await readFile(new URL("../src/lib/mio/repository.ts", import.meta.url), "utf8");
assert.match(browserRepository, /async function requireUser\(\)[\s\S]{0,220}client\.auth\.getUser\(\)/, "browser repository operations must require a verified Supabase user");
assert.match(browserRepository, /client\.schema\("mio"\)/, "browser repository operations must use only the Mio schema");
assert.match(browserRepository, /\.eq\("owner_id", user\.id\)/, "browser repository reads must explicitly scope rows to the authenticated owner");
assert.doesNotMatch(browserRepository, /SUPABASE_SERVICE_ROLE_KEY|service_role|NEXT_PUBLIC_SUPABASE_URL/i, "browser repository must not use privileged credentials or generic legacy project configuration");

const knowledgeWorkspace = await readFile(new URL("../src/components/mio/knowledge-workspace.tsx", import.meta.url), "utf8");
assert.match(knowledgeWorkspace, /client\.auth\.getUser\(\)/, "knowledge workspace must resolve the authenticated user before loading private data");
assert.match(knowledgeWorkspace, /client\.auth\.onAuthStateChange/, "knowledge workspace must react to account changes");
assert.match(knowledgeWorkspace, /client\.schema\("mio"\)/, "knowledge workspace database operations must use only the Mio schema");
assert.match(knowledgeWorkspace, /\.eq\("owner_id", userId\)/, "knowledge workspace reads and mutations must scope rows to the current owner");
assert.match(knowledgeWorkspace, /const BUCKET = "mio-private-documents"/, "documents must use the dedicated private Mio bucket");
assert.match(knowledgeWorkspace, /client\.storage\.from\(BUCKET\)\.upload/, "document uploads must use the private Mio bucket");
assert.match(knowledgeWorkspace, /client\.storage\.from\(BUCKET\)\.createSignedUrl/, "document downloads must use short-lived signed URLs");
assert.match(knowledgeWorkspace, /client\.storage\.from\(BUCKET\)\.remove/, "document deletion and cleanup must target the private Mio bucket");
assert.match(knowledgeWorkspace, /const MAX_FILE_SIZE = 10 \* 1024 \* 1024/, "browser upload validation must retain the 10 MB limit");
assert.doesNotMatch(knowledgeWorkspace, /SUPABASE_SERVICE_ROLE_KEY|service_role|NEXT_PUBLIC_SUPABASE_URL/i, "knowledge workspace must not use privileged credentials or generic legacy project configuration");

const workspacePage = await readFile(new URL("../src/app/mio/page.tsx", import.meta.url), "utf8");
assert.match(workspacePage, /client\.auth\.onAuthStateChange/, "workspace account changes must invalidate previous private state");
assert.match(workspacePage, /signInWithPassword/, "the existing Auth rollback path must remain available until private-session migration is proven");

console.log("Mio API authentication and browser data-boundary regression tests passed.");

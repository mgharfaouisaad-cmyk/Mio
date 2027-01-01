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

console.log("Mio API authentication boundary tests passed (13 assertions).");

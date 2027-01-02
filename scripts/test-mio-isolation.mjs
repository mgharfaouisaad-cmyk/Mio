import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";
import { appendLegacyWorkspaceSnapshot, parseLegacyWorkspaceArchive, claimLegacyWorkspaceSnapshot } from "../src/lib/mio/local-workspace.mjs";

const source = await readFile(new URL("../src/lib/supabase/mio-config.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const sandbox = { module: { exports: {} }, exports: {}, URL };
sandbox.exports = sandbox.module.exports;
vm.runInNewContext(compiled, sandbox, { timeout: 1000 });
const { resolveMioSupabaseConfig } = sandbox.module.exports;

const validRef = "abcdefghijklmnopqrst";
const sharedRef = "thrgplygafnwuntqyqoq";
const validEnv = {
  NEXT_PUBLIC_MIO_SUPABASE_URL: `https://${validRef}.supabase.co`,
  NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
  NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF: validRef,
};

assert.equal(resolveMioSupabaseConfig(validEnv).reason, "project_not_verified", "unknown projects are rejected by default");
assert.equal(resolveMioSupabaseConfig(validEnv, [validRef]).ok, true, "accept an explicitly verified project");
assert.equal(resolveMioSupabaseConfig({
  NEXT_PUBLIC_MIO_SUPABASE_URL: `https://${sharedRef}.supabase.co`,
  NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
  NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF: sharedRef,
}).ok, true, "accept only the specifically audited shared project for logical isolation");
assert.equal(resolveMioSupabaseConfig({
  ...validEnv,
  NEXT_PUBLIC_MIO_SUPABASE_URL: "https://otherproject.supabase.co",
}, [validRef]).reason, "project_ref_mismatch");
assert.equal(resolveMioSupabaseConfig({
  ...validEnv,
  NEXT_PUBLIC_MIO_SUPABASE_URL: "http://abcdefghijklmnopqrst.supabase.co",
}, [validRef]).reason, "insecure_url");
assert.equal(resolveMioSupabaseConfig({
  ...validEnv,
  NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF: "",
}, [validRef]).reason, "missing_configuration");
assert.equal(resolveMioSupabaseConfig({
  NEXT_PUBLIC_SUPABASE_URL: `https://${sharedRef}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "legacy_key",
}, [validRef]).reason, "missing_configuration", "legacy Benchmark variables must not configure Mio");

console.log("Mio Supabase logical-isolation tests passed (7 assertions).");

const signupPage = await readFile(new URL("../src/app/signup/page.tsx", import.meta.url), "utf8");
assert.match(signupPage, /redirect\("\/mio"\)/, "public account registration must redirect to the internal Mio workspace");
assert.doesNotMatch(signupPage, /auth\.signUp|<form/, "public account registration must not expose an account form");


// Guard the Mio-owned source tree against accidental use of the legacy Benchmark client.
async function assertMioSourceIsolation(directoryUrl) {
  for (const entry of await readdir(directoryUrl, { withFileTypes: true })) {
    const entryUrl = new URL(entry.name + (entry.isDirectory() ? "/" : ""), directoryUrl);
    if (entry.isDirectory()) { await assertMioSourceIsolation(entryUrl); continue; }
    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    const code = await readFile(entryUrl, "utf8");
    assert.doesNotMatch(code, /\bcreateClient\b/, "Mio source must not use the legacy Supabase client: " + entryUrl.pathname);
    assert.doesNotMatch(code, /NEXT_PUBLIC_SUPABASE_(URL|PUBLISHABLE_KEY|ANON_KEY)/, "Mio source must not read legacy Benchmark environment variables: " + entryUrl.pathname);
  }
}

for (const path of ["../src/app/mio/", "../src/app/api/mio/", "../src/components/mio/", "../src/lib/mio/"]) {
  await assertMioSourceIsolation(new URL(path, import.meta.url));
}

console.log("Mio source-tree logical-isolation checks passed.");

const legacyWorkspace = {
  projects: [{ id: "p1", name: "Projet historique", description: "Archive locale", createdAt: "2026-12-01T00:00:00.000Z" }],
  entries: [{ id: "e1", projectId: "p1", kind: "note", title: "Décision historique", body: "À vérifier avant import", done: false, createdAt: "2026-12-02T00:00:00.000Z" }],
};
const legacyRaw = JSON.stringify(legacyWorkspace);
const archiveOne = appendLegacyWorkspaceSnapshot(null, legacyRaw, "2027-01-02T10:00:00.000Z");
assert.ok(archiveOne, "a valid historical workspace must be quarantined");
assert.equal(appendLegacyWorkspaceSnapshot(archiveOne, legacyRaw, "2027-01-02T10:01:00.000Z"), null, "identical snapshots must not be duplicated");
const recoveryCandidates = parseLegacyWorkspaceArchive(archiveOne, "owner-a");
assert.equal(recoveryCandidates.length, 1, "an unassigned archive must be offered for explicit recovery");
assert.equal(recoveryCandidates[0].projects.length, 1, "recovery preview must validate and expose project counts");
assert.equal(recoveryCandidates[0].entries.length, 1, "recovery preview must validate and expose entry counts");
assert.deepEqual(parseLegacyWorkspaceArchive(archiveOne, ""), [], "recovery must require an authenticated owner");
const claimedArchive = claimLegacyWorkspaceSnapshot(archiveOne, legacyRaw, "owner-a", "2027-01-02T10:02:00.000Z");
assert.ok(claimedArchive, "an explicit completed claim must be recorded");
assert.deepEqual(parseLegacyWorkspaceArchive(claimedArchive, "owner-a"), [], "a claimed archive must no longer be offered");
assert.deepEqual(parseLegacyWorkspaceArchive(claimedArchive, "owner-b"), [], "a claimed archive must never be reassigned to another account");
assert.equal(claimLegacyWorkspaceSnapshot(claimedArchive, legacyRaw, "owner-b", "2027-01-02T10:03:00.000Z"), null, "a second account cannot claim an already claimed archive");

const mioPage = await readFile(new URL("../src/app/mio/page.tsx", import.meta.url), "utf8");
assert.match(mioPage, /!legacyRecoverySource && transferPreview\.projectsToCreate\.length === 0 && transferPreview\.entriesToCreate\.length === 0/, "a fully reconciled legacy archive must still allow explicit confirmation and local claim without cloud writes");

assert.equal(parseLegacyWorkspaceArchive("{malformed", "owner-a").length, 0, "malformed archives must be rejected safely");
assert.equal(parseLegacyWorkspaceArchive(JSON.stringify({ snapshots: [{ capturedAt: "2027-01-02T10:04:00.000Z", workspace: JSON.stringify({ ...legacyWorkspace, entries: [...legacyWorkspace.entries, { id: "bad" }] }) }] }), "owner-a").length, 0, "a partially malformed archive must be rejected as a whole instead of silently dropping rows");
assert.equal(claimLegacyWorkspaceSnapshot("{malformed", legacyRaw, "owner-a", "2027-01-02T10:03:00.000Z"), null, "malformed archives must never be mutated");
console.log("Mio legacy archive recovery regression tests passed (11 assertions).");

const rlsOptimization = await readFile(new URL("../supabase/mio/migrations/0005_mio_rls_initplan_optimization.sql", import.meta.url), "utf8");
assert.equal((rlsOptimization.match(/owner_id = \(select auth\.uid\(\)\)/g) ?? []).length, 4, "both Mio conversation RLS policies must evaluate auth.uid() through a scalar subquery for USING and WITH CHECK");
assert.equal((rlsOptimization.match(/create policy mio_(?:conversations|conversation_messages)_owner_all/g) ?? []).length, 2, "the optimization must recreate only the two audited Mio owner policies");
assert.equal((rlsOptimization.match(/for all to authenticated/g) ?? []).length, 2, "the optimized policies must preserve the authenticated-only role scope");
assert.ok(/^--[\s\S]*?begin;[\s\S]*commit;\s*$/.test(rlsOptimization), "RLS policy replacement must be atomic so a failed create cannot leave an owner policy missing");
assert.equal(/public\.|benchmark_|enteros_/i.test(rlsOptimization), false, "the Mio RLS optimization must not touch Benchmark, EnterOS, or public-schema policies");
console.log("Mio conversation RLS performance regression tests passed (5 assertions).");



import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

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

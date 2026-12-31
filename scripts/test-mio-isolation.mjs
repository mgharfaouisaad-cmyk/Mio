import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
const validEnv = {
  NEXT_PUBLIC_MIO_SUPABASE_URL: `https://${validRef}.supabase.co`,
  NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
  NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF: validRef,
};

assert.equal(resolveMioSupabaseConfig(validEnv).reason, "project_not_verified", "no project is trusted by default");
assert.equal(resolveMioSupabaseConfig(validEnv, [validRef]).ok, true, "accept a verified matching project");
assert.equal(resolveMioSupabaseConfig({ ...validEnv, NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF: "thrgplygafnwuntqyqoq" }, ["thrgplygafnwuntqyqoq"]).reason, "shared_project_blocked");
assert.equal(resolveMioSupabaseConfig({ ...validEnv, NEXT_PUBLIC_MIO_SUPABASE_URL: "https://otherproject.supabase.co" }, [validRef]).reason, "project_ref_mismatch");
assert.equal(resolveMioSupabaseConfig({ ...validEnv, NEXT_PUBLIC_MIO_SUPABASE_URL: "http://abcdefghijklmnopqrst.supabase.co" }, [validRef]).reason, "insecure_url");
assert.equal(resolveMioSupabaseConfig({ ...validEnv, NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF: "" }, [validRef]).reason, "missing_configuration");
assert.equal(resolveMioSupabaseConfig({
  NEXT_PUBLIC_SUPABASE_URL: "https://thrgplygafnwuntqyqoq.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "legacy_key",
}, [validRef]).reason, "missing_configuration", "legacy Benchmark variables must not configure Mio");

console.log("Mio Supabase isolation tests passed (7 assertions).");

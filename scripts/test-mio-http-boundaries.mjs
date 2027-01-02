import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const port = 4317;
const origin = "http://127.0.0.1:" + port;
const child = spawn(process.execPath, [
  "node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port),
], {
  env: {
    ...process.env,
    PORT: String(port),
    NODE_ENV: "development",
    NEXT_PUBLIC_MIO_SUPABASE_URL: "",
    NEXT_PUBLIC_MIO_SUPABASE_PUBLISHABLE_KEY: "",
    NEXT_PUBLIC_MIO_SUPABASE_PROJECT_REF: "",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let output = "";
child.stdout.on("data", chunk => { output += chunk.toString(); });
child.stderr.on("data", chunk => { output += chunk.toString(); });

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (child.exitCode !== null) throw new Error("Next server exited before becoming ready:\n" + output);
    try {
      const response = await fetch(origin + "/api/mio/conversations", { signal: AbortSignal.timeout(1500) });
      if (response.status === 503) {
        ready = true;
        break;
      }
    } catch { /* Server is still starting. */ }
    await sleep(500);
  }
  assert.equal(ready, true, "Next development server must start and expose the Mio API route");

  const unauthenticatedGet = await fetch(origin + "/api/mio/conversations", { cache: "no-store" });
  assert.equal(unauthenticatedGet.status, 503, "missing Mio backend configuration must fail closed");

  const crossOriginMutation = await fetch(origin + "/api/mio/conversations", {
    method: "POST",
    headers: {
      origin: "https://attacker.example",
      "sec-fetch-site": "cross-site",
      "content-type": "application/json",
    },
    body: JSON.stringify({ title: "must be rejected" }),
  });
  assert.equal(crossOriginMutation.status, 403, "cross-origin mutations must be rejected before backend access");



  const documentCrossOrigin = await fetch(origin + "/api/mio/documents/file", {
    method: "POST",
    headers: {
      origin: "https://attacker.example",
      "sec-fetch-site": "cross-site",
      "content-type": "application/json",
    },
    body: JSON.stringify({ action: "prepare", filename: "private.pdf", mimeType: "application/pdf", sizeBytes: 12 }),
  });
  assert.equal(documentCrossOrigin.status, 403, "document upload mutations must reject cross-origin requests before backend access");

  const unauthenticatedDocumentRead = await fetch(origin + "/api/mio/documents/file?id=00000000-0000-4000-8000-000000000001", { cache: "no-store" });
  assert.equal(unauthenticatedDocumentRead.status, 503, "document reads must fail closed when the Mio backend is not configured");

  console.log("Mio HTTP route and origin-boundary smoke tests passed.");
} finally {
  child.kill("SIGTERM");
  await Promise.race([
    new Promise(resolve => child.once("exit", resolve)),
    sleep(3000),
  ]);
}

const STATIC_ALLOWED_ORIGINS = new Set([
  "https://genesis.1saz.com",
  "https://genesis-benchmark.vercel.app",
]);

function addConfiguredOrigin(target, value) {
  if (!value || typeof value !== "string") return;
  const candidate = value.trim();
  if (!candidate) return;
  try {
    const hasScheme = candidate.startsWith("https://") || candidate.startsWith("http://");
    const url = new URL(hasScheme ? candidate : "https://" + candidate);
    if (url.protocol === "https:" && url.pathname === "/" && !url.search && !url.hash) target.add(url.origin);
  } catch {
    // Invalid deployment configuration is ignored; it never broadens access.
  }
}

/** Require an exact same-origin browser mutation from a configured Mio deployment. */
export function isMioSameOriginMutation(request, env = process.env) {
  const originHeader = request.headers.get("origin");
  if (!originHeader || originHeader === "null") return false;

  let origin;
  let requestOrigin;
  try {
    const parsedOrigin = new URL(originHeader);
    if (parsedOrigin.origin !== originHeader || (parsedOrigin.protocol !== "https:" && env.NODE_ENV === "production")) return false;
    origin = parsedOrigin.origin;
    requestOrigin = new URL(request.url).origin;
  } catch {
    return false;
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return false;

  const allowed = new Set(STATIC_ALLOWED_ORIGINS);
  addConfiguredOrigin(allowed, env.VERCEL_URL);
  addConfiguredOrigin(allowed, env.VERCEL_PROJECT_PRODUCTION_URL);
  for (const item of (env.MIO_ALLOWED_ORIGINS || "").split(",")) addConfiguredOrigin(allowed, item);

  if (env.NODE_ENV !== "production") {
    try {
      const host = new URL(request.url).hostname;
      if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") allowed.add(requestOrigin);
    } catch {
      // Invalid request URL is rejected below.
    }
  }

  return origin === requestOrigin && allowed.has(origin);
}

/** Read a JSON request body with a hard byte ceiling before parsing it. */
export async function readMioJsonBody(request, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) throw new TypeError("maxBytes must be a positive safe integer");

  const contentType = (request.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") return { ok: false, status: 415, error: "Type de contenu JSON requis." };

  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null) {
    const normalizedLength = lengthHeader.trim();
    if (!normalizedLength || Array.from(normalizedLength).some(character => character < "0" || character > "9")) {
      return { ok: false, status: 400, error: "Longueur du corps de requête invalide." };
    }
    const declaredLength = Number(lengthHeader);
    if (!Number.isSafeInteger(declaredLength) || declaredLength > maxBytes) {
      try { await request.body?.cancel(); } catch { /* The request may already be closed. */ }
      return { ok: false, status: 413, error: "Corps de requête trop volumineux." };
    }
  }

  if (!request.body) return { ok: false, status: 400, error: "Corps JSON vide." };
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch { /* The request may already be closed. */ }
        return { ok: false, status: 413, error: "Corps de requête trop volumineux." };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Lecture du corps JSON impossible." };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, status: 400, error: "Un objet JSON est requis." };
    return { ok: true, value };
  } catch {
    return { ok: false, status: 400, error: "Corps JSON invalide." };
  }
}

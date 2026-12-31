/** Dedicated Mio provider opt-in. Generic provider keys are intentionally ignored. */
export function getMioProviderConfig(env) {
  const explicitlyEnabled = env.MIO_AI_PROVIDER_ENABLED === "true";
  const apiKey = typeof env.MIO_OPENAI_API_KEY === "string" ? env.MIO_OPENAI_API_KEY.trim() : "";
  const model = typeof env.MIO_MODEL === "string" && env.MIO_MODEL.trim()
    ? env.MIO_MODEL.trim()
    : "gpt-4.1-mini";

  if (!explicitlyEnabled) return { enabled: false, reason: "approval_required", apiKey: null, model };
  if (!apiKey) return { enabled: false, reason: "missing_dedicated_key", apiKey: null, model };
  return { enabled: true, reason: null, apiKey, model };
}

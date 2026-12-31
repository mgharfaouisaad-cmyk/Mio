import test from "node:test";
import assert from "node:assert/strict";
import { getMioProviderConfig } from "../src/lib/mio/provider-config.mjs";

test("provider is disabled by default even if a generic key exists", () => {
  const config = getMioProviderConfig({ OPENAI_API_KEY: "shared-key" });
  assert.equal(config.enabled, false);
  assert.equal(config.reason, "approval_required");
  assert.equal(config.apiKey, null);
});

test("explicit enablement without a Mio-specific key remains blocked", () => {
  const config = getMioProviderConfig({ MIO_AI_PROVIDER_ENABLED: "true", OPENAI_API_KEY: "shared-key" });
  assert.equal(config.enabled, false);
  assert.equal(config.reason, "missing_dedicated_key");
  assert.equal(config.apiKey, null);
});

test("a dedicated key is ignored unless explicit enablement is true", () => {
  const config = getMioProviderConfig({ MIO_OPENAI_API_KEY: "mio-key" });
  assert.equal(config.enabled, false);
  assert.equal(config.apiKey, null);
});

test("provider is enabled only with explicit opt-in and a dedicated key", () => {
  const config = getMioProviderConfig({ MIO_AI_PROVIDER_ENABLED: "true", MIO_OPENAI_API_KEY: " mio-key ", MIO_MODEL: "gpt-test" });
  assert.equal(config.enabled, true);
  assert.equal(config.reason, null);
  assert.equal(config.apiKey, "mio-key");
  assert.equal(config.model, "gpt-test");
});

test("default model is stable and generic variables are never used as fallbacks", () => {
  const config = getMioProviderConfig({ MIO_AI_PROVIDER_ENABLED: "true", OPENAI_API_KEY: "shared-key" });
  assert.equal(config.enabled, false);
  assert.equal(config.apiKey, null);
  assert.equal(config.model, "gpt-4.1-mini");
});

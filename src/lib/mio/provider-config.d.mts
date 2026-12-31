export type MioProviderConfig = {
  enabled: boolean;
  reason: "approval_required" | "missing_dedicated_key" | null;
  apiKey: string | null;
  model: string;
};
export function getMioProviderConfig(env: Record<string, string | undefined>): MioProviderConfig;

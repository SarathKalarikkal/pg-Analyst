import type { PGAnalystConfig } from "@pg-analyst/shared";

export const DEFAULT_CONFIG: Omit<PGAnalystConfig, "connectionString"> = {
  llm: {
    provider: "openai",
    model: "gpt-4.1-mini",
    apiKeyEnvVar: "OPENAI_API_KEY",
    baseUrl: "http://localhost:11434"
  },
  limits: {
    maxRows: 1000,
    timeoutMs: 5000,
    fallbackLimit: 200
  },
  debug: false,
  metadataSchema: "analyst_meta"
};

export const DEFAULT_TOP_K = 6;
export const MAX_REPAIR_ATTEMPTS = 2;

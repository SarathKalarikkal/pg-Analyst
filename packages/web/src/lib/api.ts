import type { AskResponse } from "@pg-analyst/shared";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4010";

export interface RuntimeConfig {
  llm: {
    provider: "openai" | "ollama";
    model: string;
  };
  limits: {
    maxRows: number;
    timeoutMs: number;
    fallbackLimit: number;
  };
  debug: boolean;
  metadataSchema: string;
}

export async function askQuestion(question: string): Promise<AskResponse> {
  const response = await fetch(`${API_URL}/ask`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: "Request failed" }));
    throw new Error(err.error || "Request failed");
  }

  return response.json() as Promise<AskResponse>;
}

export async function initializeSchema(): Promise<{ chunkCount: number }> {
  const response = await fetch(`${API_URL}/init`, { method: "POST" });
  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: "Init failed" }));
    throw new Error(err.error || "Init failed");
  }
  return response.json() as Promise<{ chunkCount: number }>;
}

export async function fetchRuntimeConfig(): Promise<RuntimeConfig> {
  const response = await fetch(`${API_URL}/config`);
  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: "Config request failed" }));
    throw new Error(err.error || "Config request failed");
  }
  return response.json() as Promise<RuntimeConfig>;
}

import { z } from "zod";

export type SchemaObjectType = "table" | "column" | "relation" | "metric";

export interface SchemaChunk {
  objectType: SchemaObjectType;
  objectName: string;
  contentText: string;
}

export const GeneratedSQLSchema = z.object({
  sql: z.string().min(1),
  reasoning: z.string().min(1),
  assumptions: z.string().min(1)
});

export type GeneratedSQL = z.infer<typeof GeneratedSQLSchema>;

export interface AskRequest {
  question: string;
}

export interface QueryExecution {
  rows: Record<string, unknown>[];
  rowCount: number;
  executionMs: number;
}

export interface PerformanceNote {
  severity: "info" | "warning";
  message: string;
}

export interface AskResponse {
  question: string;
  sql: string;
  reasoning: string;
  assumptions: string;
  retrievedChunks: SchemaChunk[];
  execution: QueryExecution;
  performanceNotes: PerformanceNote[];
}

export interface PGAnalystConfig {
  connectionString: string;
  llm: {
    provider: "openai" | "ollama";
    model: string;
    apiKeyEnvVar?: string;
    baseUrl?: string;
  };
  limits: {
    maxRows: number;
    timeoutMs: number;
    fallbackLimit: number;
  };
  debug: boolean;
  metadataSchema: string;
}

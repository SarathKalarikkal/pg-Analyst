import type { AskResponse, GeneratedSQL, PGAnalystConfig } from "@pg-analyst/shared";
import { DEFAULT_TOP_K, MAX_REPAIR_ATTEMPTS } from "./config.js";
import { PostgresClient } from "./db/client.js";
import { ensureMetadataSchema, refreshSchemaEmbeddings, retrieveRelevantChunks } from "./embeddings/store.js";
import { runExplain, runSafeQuery } from "./execution/runner.js";
import { analyzeExplainPlan } from "./explain/analyzer.js";
import type { LLMProvider } from "./llm/provider.js";
import { buildGenerationPrompt, buildRepairPrompt } from "./rag/prompt.js";
import { introspectSchema } from "./schema/introspection.js";
import { validateAndNormalizeSql } from "./sql/validator.js";

export class PGAnalystEngine {
  private readonly db: PostgresClient;

  constructor(
    private readonly config: PGAnalystConfig,
    private readonly provider: LLMProvider
  ) {
    this.db = new PostgresClient(config.connectionString);
  }

  public async close(): Promise<void> {
    await this.db.close();
  }

  public getRuntimeConfig(): {
    llm: {
      provider: PGAnalystConfig["llm"]["provider"];
      model: string;
    };
    limits: PGAnalystConfig["limits"];
    debug: boolean;
    metadataSchema: string;
  } {
    return {
      llm: {
        provider: this.config.llm.provider,
        model: this.config.llm.model
      },
      limits: this.config.limits,
      debug: this.config.debug,
      metadataSchema: this.config.metadataSchema
    };
  }

  public async init(): Promise<{ chunkCount: number }> {
    await ensureMetadataSchema(this.db, this.config.metadataSchema);
    const chunks = await introspectSchema(this.db);
    await refreshSchemaEmbeddings(this.db, this.config.metadataSchema, chunks);
    return { chunkCount: chunks.length };
  }

  public async ask(question: string): Promise<AskResponse> {
    const chunks = await retrieveRelevantChunks(
      this.db,
      this.config.metadataSchema,
      question,
      DEFAULT_TOP_K
    );

    const firstPrompt = buildGenerationPrompt(question, chunks);
    let generated = await this.provider.generateStructured(firstPrompt);
    let finalSql = "";

    for (let attempt = 0; attempt <= MAX_REPAIR_ATTEMPTS; attempt += 1) {
      const candidate = validateAndNormalizeSql(generated.sql, {
        fallbackLimit: this.config.limits.fallbackLimit
      });

      if (!candidate.valid) {
        if (attempt >= MAX_REPAIR_ATTEMPTS) {
          throw new Error(`SQL validation failed: ${candidate.reason}`);
        }

        generated = await this.provider.generateStructured(
          buildRepairPrompt(question, generated.sql, candidate.reason ?? "Unknown validation error", chunks)
        );
        continue;
      }

      finalSql = candidate.sql;

      try {
        const execution = await runSafeQuery(
          this.db,
          finalSql,
          this.config.limits.maxRows,
          this.config.limits.timeoutMs
        );
        const explain = await runExplain(this.db, finalSql);
        const performanceNotes = analyzeExplainPlan(explain);

        return {
          question,
          sql: finalSql,
          reasoning: generated.reasoning,
          assumptions: generated.assumptions,
          retrievedChunks: chunks,
          execution,
          performanceNotes
        };
      } catch (error) {
        if (attempt >= MAX_REPAIR_ATTEMPTS) {
          throw error;
        }

        const message = (error as Error).message;
        generated = await this.provider.generateStructured(
          buildRepairPrompt(question, finalSql, message, chunks)
        );
      }
    }

    throw new Error("Unexpected flow: SQL generation loop exhausted");
  }
}

export function maskConnectionString(input: string): string {
  return input.replace(/:\/\/([^:]+):([^@]+)@/, "://$1:***@");
}

export function formatDebugRecord(question: string, generated: GeneratedSQL): string {
  return JSON.stringify(
    {
      at: new Date().toISOString(),
      question,
      generatedSql: generated.sql
    },
    null,
    2
  );
}

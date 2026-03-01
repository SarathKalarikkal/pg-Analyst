import { randomUUID } from "node:crypto";
import type { SchemaChunk } from "@pg-analyst/shared";
import { PostgresClient } from "../db/client.js";

function safeIdentifier(input: string): string {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(input)) {
    throw new Error(`Invalid SQL identifier: ${input}`);
  }
  if (input.startsWith("pg_")) {
    throw new Error("metadataSchema cannot start with 'pg_' (reserved by PostgreSQL)");
  }
  return input;
}

function hashEmbedding(content: string, dims = 64): number[] {
  const vector = Array.from<number>({ length: dims }).fill(0);
  for (let i = 0; i < content.length; i += 1) {
    vector[i % dims] += content.charCodeAt(i) / 255;
  }
  return vector.map((value) => Number((value / Math.max(content.length, 1)).toFixed(6)));
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);

  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function ensureMetadataSchema(db: PostgresClient, schemaName: string): Promise<void> {
  const safeSchema = safeIdentifier(schemaName);
  await db.query(`CREATE SCHEMA IF NOT EXISTS ${safeSchema};`);

  await db.query(`
    CREATE TABLE IF NOT EXISTS ${safeSchema}.schema_embeddings (
      id uuid PRIMARY KEY,
      object_type text NOT NULL,
      object_name text NOT NULL,
      content_text text NOT NULL,
      embedding_json jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
}

export async function refreshSchemaEmbeddings(
  db: PostgresClient,
  schemaName: string,
  chunks: SchemaChunk[]
): Promise<void> {
  const safeSchema = safeIdentifier(schemaName);
  await db.query(`TRUNCATE TABLE ${safeSchema}.schema_embeddings;`);

  for (const chunk of chunks) {
    const vector = hashEmbedding(chunk.contentText);
    await db.query(
      `
      INSERT INTO ${safeSchema}.schema_embeddings
      (id, object_type, object_name, content_text, embedding_json)
      VALUES ($1, $2, $3, $4, $5::jsonb);
    `,
      [randomUUID(), chunk.objectType, chunk.objectName, chunk.contentText, JSON.stringify(vector)]
    );
  }
}

export async function retrieveRelevantChunks(
  db: PostgresClient,
  schemaName: string,
  question: string,
  topK: number
): Promise<SchemaChunk[]> {
  const safeSchema = safeIdentifier(schemaName);
  const queryEmbedding = hashEmbedding(question);

  const result = await db.query<{
    object_type: SchemaChunk["objectType"];
    object_name: string;
    content_text: string;
    embedding_json: number[];
  }>(`
    SELECT object_type, object_name, content_text, embedding_json
    FROM ${safeSchema}.schema_embeddings;
  `);

  const ranked = result.rows
    .map((row) => ({
      row,
      score: cosineSimilarity(queryEmbedding, row.embedding_json)
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map(({ row }) => ({
      objectType: row.object_type,
      objectName: row.object_name,
      contentText: row.content_text
    }));

  return ranked;
}

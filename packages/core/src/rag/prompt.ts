import type { SchemaChunk } from "@pg-analyst/shared";

export function buildGenerationPrompt(question: string, chunks: SchemaChunk[]): string {
  const context = chunks
    .map((chunk, index) => `Chunk ${index + 1}:\n${chunk.contentText}`)
    .join("\n\n");

  return [
    "Context:",
    context,
    "",
    "User Question:",
    question,
    "",
    "Rules:",
    "- Generate exactly one PostgreSQL SELECT statement",
    "- Avoid system schemas",
    "- Include LIMIT when a full dataset is possible",
    "- Use explicit schema-qualified table names when available"
  ].join("\n");
}

export function buildRepairPrompt(question: string, previousSql: string, error: string, chunks: SchemaChunk[]): string {
  return [
    buildGenerationPrompt(question, chunks),
    "",
    "Previous SQL:",
    previousSql,
    "",
    "Error:",
    error,
    "",
    "Repair the SQL and return JSON in the same shape."
  ].join("\n");
}

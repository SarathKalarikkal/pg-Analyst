import { parse } from "pgsql-ast-parser";

const BANNED_KEYWORDS = new Set([
  "insert",
  "update",
  "delete",
  "drop",
  "alter",
  "truncate",
  "create",
  "grant",
  "revoke"
]);

export interface ValidationOptions {
  fallbackLimit: number;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  sql: string;
}

export function validateAndNormalizeSql(sql: string, options: ValidationOptions): ValidationResult {
  const trimmed = sql.trim().replace(/;+$/g, "");

  if (!trimmed) {
    return { valid: false, reason: "SQL is empty", sql: trimmed };
  }

  for (const keyword of BANNED_KEYWORDS) {
    const regex = new RegExp(`\\b${keyword}\\b`, "i");
    if (regex.test(trimmed)) {
      return { valid: false, reason: `Keyword not allowed: ${keyword.toUpperCase()}`, sql: trimmed };
    }
  }

  let statements;
  try {
    statements = parse(trimmed);
  } catch (error) {
    return {
      valid: false,
      reason: `Failed to parse SQL: ${(error as Error).message}`,
      sql: trimmed
    };
  }

  if (statements.length !== 1) {
    return { valid: false, reason: "Multiple statements are not allowed", sql: trimmed };
  }

  const stmt = statements[0];
  if (stmt.type !== "select") {
    return { valid: false, reason: "Only SELECT statements are allowed", sql: trimmed };
  }

  if (/\b(pg_catalog|information_schema|pg_toast)\b/i.test(trimmed)) {
    return { valid: false, reason: "System schemas are not allowed", sql: trimmed };
  }

  const withLimit = /\blimit\b/i.test(trimmed) ? trimmed : `${trimmed} LIMIT ${options.fallbackLimit}`;

  return { valid: true, sql: withLimit };
}

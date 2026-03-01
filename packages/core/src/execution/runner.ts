import type { QueryExecution } from "@pg-analyst/shared";
import { PostgresClient } from "../db/client.js";

export async function runSafeQuery(
  db: PostgresClient,
  sql: string,
  maxRows: number,
  timeoutMs: number
): Promise<QueryExecution> {
  const startedAt = performance.now();

  const result = await db.withClient(async (client) => {
    await client.query("BEGIN;");
    await client.query("SET TRANSACTION READ ONLY;");
    await client.query(`SET LOCAL statement_timeout = ${timeoutMs};`);

    try {
      const queryResult = await client.query<Record<string, unknown>>(sql);
      await client.query("COMMIT;");
      return queryResult;
    } catch (error) {
      await client.query("ROLLBACK;");
      throw error;
    }
  });

  const cappedRows = result.rows.slice(0, maxRows);
  const executionMs = Math.round((performance.now() - startedAt) * 100) / 100;

  return {
    rows: cappedRows,
    rowCount: Math.min(result.rowCount ?? cappedRows.length, maxRows),
    executionMs
  };
}

export async function runExplain(db: PostgresClient, sql: string): Promise<unknown> {
  const result = await db.query<{ "QUERY PLAN": unknown }>(`EXPLAIN (FORMAT JSON) ${sql}`);
  return result.rows[0]?.["QUERY PLAN"];
}

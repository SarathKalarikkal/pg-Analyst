import { Pool } from "pg";

interface SimpleQueryResult<T> {
  rows: T[];
  rowCount: number | null;
}

interface SimpleClient {
  query: <R = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<SimpleQueryResult<R>>;
}

export class PostgresClient {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  public async query<T = Record<string, unknown>>(
    text: string,
    params: unknown[] = []
  ): Promise<SimpleQueryResult<T>> {
    const result = await this.pool.query(text, params);
    return { rows: result.rows as T[], rowCount: result.rowCount };
  }

  public async withClient<T>(fn: (client: SimpleClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      const wrapped: SimpleClient = {
        query: async <R = Record<string, unknown>>(text: string, params: unknown[] = []) => {
          const result = await client.query(text, params);
          return { rows: result.rows as R[], rowCount: result.rowCount };
        }
      };
      return await fn(wrapped);
    } finally {
      client.release();
    }
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }
}

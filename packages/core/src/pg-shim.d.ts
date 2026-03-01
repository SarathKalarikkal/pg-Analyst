declare module "pg" {
  export class Pool {
    constructor(config?: { connectionString?: string });
    query(text: string, params?: unknown[]): Promise<{ rows: any[]; rowCount: number | null }>;
    connect(): Promise<{
      query(text: string, params?: unknown[]): Promise<{ rows: any[]; rowCount: number | null }>;
      release(): void;
    }>;
    end(): Promise<void>;
  }
}

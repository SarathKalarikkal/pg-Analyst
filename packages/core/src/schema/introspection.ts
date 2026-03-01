import type { SchemaChunk } from "@pg-analyst/shared";
import { PostgresClient } from "../db/client.js";

interface TableInfo {
  schema: string;
  name: string;
  estimatedRows: number;
}

interface ColumnInfo {
  tableSchema: string;
  tableName: string;
  columnName: string;
  dataType: string;
  isNullable: string;
}

interface RelationInfo {
  sourceSchema: string;
  sourceTable: string;
  sourceColumn: string;
  targetSchema: string;
  targetTable: string;
  targetColumn: string;
}

interface IndexInfo {
  schema: string;
  tableName: string;
  indexName: string;
}

export async function introspectSchema(db: PostgresClient): Promise<SchemaChunk[]> {
  const tables = await db.query<TableInfo>(`
    SELECT
      c.relnamespace::regnamespace::text AS schema,
      c.relname AS name,
      COALESCE(c.reltuples, 0)::bigint AS "estimatedRows"
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind = 'r'
      AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
    ORDER BY n.nspname, c.relname;
  `);

  const columns = await db.query<ColumnInfo>(`
    SELECT
      table_schema AS "tableSchema",
      table_name AS "tableName",
      column_name AS "columnName",
      data_type AS "dataType",
      is_nullable AS "isNullable"
    FROM information_schema.columns
    WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
    ORDER BY table_schema, table_name, ordinal_position;
  `);

  const relations = await db.query<RelationInfo>(`
    SELECT
      tc.table_schema AS "sourceSchema",
      tc.table_name AS "sourceTable",
      kcu.column_name AS "sourceColumn",
      ccu.table_schema AS "targetSchema",
      ccu.table_name AS "targetTable",
      ccu.column_name AS "targetColumn"
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON ccu.constraint_name = tc.constraint_name
     AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY';
  `);

  const indexes = await db.query<IndexInfo>(`
    SELECT
      schemaname AS schema,
      tablename AS "tableName",
      indexname AS "indexName"
    FROM pg_indexes
    WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
    ORDER BY schemaname, tablename;
  `);

  return buildSchemaChunks(tables.rows, columns.rows, relations.rows, indexes.rows);
}

function buildSchemaChunks(
  tables: TableInfo[],
  columns: ColumnInfo[],
  relations: RelationInfo[],
  indexes: IndexInfo[]
): SchemaChunk[] {
  const chunks: SchemaChunk[] = [];

  for (const table of tables) {
    const tableCols = columns.filter(
      (c) => c.tableSchema === table.schema && c.tableName === table.name
    );
    const tableRels = relations.filter(
      (r) => r.sourceSchema === table.schema && r.sourceTable === table.name
    );
    const tableIndexes = indexes.filter(
      (i) => i.schema === table.schema && i.tableName === table.name
    );

    const columnLines = tableCols
      .map((col) => `  - ${col.columnName} (${col.dataType}${col.isNullable === "NO" ? ", not null" : ""})`)
      .join("\n");

    const relationLines = tableRels.length
      ? tableRels
          .map(
            (rel) =>
              `  - ${rel.sourceColumn} -> ${rel.targetSchema}.${rel.targetTable}.${rel.targetColumn}`
          )
          .join("\n")
      : "  - none";

    const indexLines = tableIndexes.length
      ? tableIndexes.map((idx) => `  - ${idx.indexName}`).join("\n")
      : "  - none";

    const chunkText = [
      `Table: ${table.schema}.${table.name}`,
      "Columns:",
      columnLines || "  - none",
      "Relations:",
      relationLines,
      `Estimated rows: ${Number(table.estimatedRows).toLocaleString("en-US")}`,
      "Indexes:",
      indexLines
    ].join("\n");

    chunks.push({
      objectType: "table",
      objectName: `${table.schema}.${table.name}`,
      contentText: chunkText
    });
  }

  return chunks;
}

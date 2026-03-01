# pg-analyst

Secure, schema-aware conversational analytics engine for PostgreSQL with strict SQL guardrails.

## What This System Does

`pg-analyst` lets users ask PostgreSQL questions in natural language and returns:

- Generated SQL
- Query results
- Model reasoning + assumptions
- Execution time
- Query plan performance notes

Flow:

1. Retrieve relevant schema context from internal metadata.
2. Ask LLM to generate structured SQL output.
3. Validate SQL with engine guardrails.
4. Execute in read-only mode with timeout and row limits.
5. Run `EXPLAIN` analysis and return notes.

## Workspace

- `packages/core`: schema introspection, RAG retrieval, LLM abstraction, SQL validation, safe execution, explain analysis.
- `packages/cli`: `pg-analyst` command line interface.
- `packages/web`: Vite + React + Tailwind UI wrapper.
- `packages/shared`: shared types and response schemas.

## From Clone To First Query

### 1) Install

```bash
npm install
npm run build
```

### 2) Configure connection

```bash
npm run -w @pg-analyst/cli dev -- connect "postgres://user:password@localhost:5432/db"
```

### 3) Configure LLM provider + model

OpenAI:

```powershell
$env:OPENAI_API_KEY="your_key_here"
npm run -w @pg-analyst/cli dev -- config set llm.provider=openai
npm run -w @pg-analyst/cli dev -- config set llm.model=gpt-4.1-mini
```

Ollama:

```bash
npm run -w @pg-analyst/cli dev -- config set llm.provider=ollama
npm run -w @pg-analyst/cli dev -- config set llm.model=llama3.1
npm run -w @pg-analyst/cli dev -- config set llm.baseUrl=http://localhost:11434
```

### 4) Initialize schema index (`init`)

```bash
npm run -w @pg-analyst/cli dev -- init
```

### 5) Ask a question from CLI

```bash
npm run -w @pg-analyst/cli dev -- ask "Revenue last month by product line"
```

### 6) Run API + Web UI

```bash
npm run -w @pg-analyst/cli dev -- serve --port 4010
npm run -w @pg-analyst/web dev
```

When using OpenAI with both CLI model and Web UI, keep the API key active in only one area at a time (CLI session or Web UI environment), not both simultaneously.
For Web UI usage, first confirm the API server is running and the API key is set correctly, then run queries.

## What `init` Does

`init` builds internal metadata used for schema-aware retrieval:

1. Introspects tables, columns, relations, indexes, estimated rows.
2. Writes chunks into `<metadataSchema>.schema_embeddings` (default `analyst_meta`).
3. Regenerates embeddings used by retrieval before SQL generation.

Run `init` again when:

- Database schema changed.
- You switched DB connection.
- You changed `metadataSchema`.

## Security Model

- LLM only proposes SQL.
- Core engine validates SQL with AST parser.
- Only one `SELECT` statement allowed.
- System schemas are blocked.
- Fallback `LIMIT` is enforced.
- Execution is wrapped in `BEGIN READ ONLY` with statement timeout.

## Status

This scaffold implements Phase 1 foundation and partial Phase 2 (`ollama` provider + repair loop and non-pgvector fallback).

## Troubleshooting

### 1) Web UI shows `Failed to fetch`

Check that API server is running:

```bash
npm run -w @pg-analyst/cli dev -- serve --port 4010
```

If web uses a different API URL, set:

```bash
# PowerShell
$env:VITE_API_URL="http://localhost:4010"
npm run -w @pg-analyst/web dev
```

### 2) Missing OpenAI API key

If CLI says API key env var is missing:

```powershell
$env:OPENAI_API_KEY="your_key_here"
npm run -w @pg-analyst/cli dev -- ask "Count orders in the last 30 days"
```

If you are also running the Web UI, avoid setting/using the key in multiple places at once. Confirm which side you are using first (CLI or Web UI), then run.

### 3) `unacceptable schema name "pg_..."`

PostgreSQL reserves schema names starting with `pg_`.

Use:

```bash
npm run -w @pg-analyst/cli dev -- config set metadataSchema=analyst_meta
npm run -w @pg-analyst/cli dev -- init
```

### 4) `extension "vector" is not available`

This project currently supports a built-in JSON embedding fallback and does not require `pgvector`.

If you still see this error, rebuild core once so CLI uses latest dist output:

```bash
npm run -w @pg-analyst/core build
npm run -w @pg-analyst/cli dev -- init
```

### 5) Query returns `null` or empty results

Usually this means no matching rows in the requested date window or missing dimensions in schema.

Try narrower diagnostics:

```bash
npm run -w @pg-analyst/cli dev -- ask "Count orders and sum total_amount for the last 90 days"
```

Then ask a refined question based on available tables/columns.

## Known Limitations

- Retrieval uses deterministic JSON-based embeddings in-app (non-`pgvector` fallback), which is slower/less accurate than production vector search.
- SQL guardrails are strict by design: only a single `SELECT` statement is allowed.
- Generated SQL quality depends on schema clarity and provider/model capability.
- Complex business metrics (semantic layers, curated measures) are not yet implemented.
- Query plan analysis currently provides heuristic notes, not full automatic tuning.
- Web UI currently depends on running CLI API server (`serve`) separately.
- Observability is basic; full structured audit logging/dashboard is not yet implemented.

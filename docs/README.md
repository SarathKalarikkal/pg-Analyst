# Architecture Notes

## Core Query Flow

1. User question
2. Retrieve top-k schema chunks from `<metadataSchema>.schema_embeddings` (default: `analyst_meta`)
3. Build grounded prompt
4. LLM generates structured JSON (`sql`, `reasoning`, `assumptions`)
5. SQL validator parses with AST and enforces guardrails
6. Safe read-only execution with timeout and row caps
7. `EXPLAIN (FORMAT JSON)` analysis for performance notes
8. Return structured response

## Internal Metadata

`analyst_meta.schema_embeddings` is created during `init` with `pgvector` by default.

## Extension Points

- Swap embedding function/provider in `packages/core/src/embeddings/store.ts`
- Add providers in `packages/core/src/llm/provider.ts`
- Extend validation rules in `packages/core/src/sql/validator.ts`
- Expand explain analysis in `packages/core/src/explain/analyzer.ts`

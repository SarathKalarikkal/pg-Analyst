import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { AskResponse } from "@pg-analyst/shared";
import { askQuestion, fetchRuntimeConfig, initializeSchema } from "./lib/api";
import { ResultPanel } from "./components/ResultPanel";

export function App() {
  const [question, setQuestion] = useState("Revenue last month by product line");
  const [result, setResult] = useState<AskResponse | undefined>();

  const askMutation = useMutation<AskResponse, Error, string>({
    mutationFn: askQuestion,
    onSuccess: (data) => setResult(data)
  });

  const initMutation = useMutation<{ chunkCount: number }, Error, void>({
    mutationFn: initializeSchema
  });

  const configQuery = useQuery({
    queryKey: ["runtime-config"],
    queryFn: fetchRuntimeConfig,
    refetchInterval: 10000
  });

  return (
    <main className="mx-auto max-w-7xl p-6 text-ink">
      <header className="mb-6 rounded-3xl border border-ink/20 bg-white/70 p-6 shadow-sm">
        <p className="text-xs uppercase tracking-[0.2em] text-ink/70">Secure Conversational Analytics</p>
        <h1 className="font-display text-4xl">pg-analyst</h1>
        <p className="mt-2 max-w-3xl text-sm text-ink/80">
          Ask PostgreSQL questions in natural language. SQL is generated, validated via AST guardrails, and executed in read-only mode.
        </p>
      </header>

      <section className="mb-6 grid gap-3 rounded-3xl border border-ink/20 bg-white/70 p-6 shadow-sm md:grid-cols-[1fr_auto_auto]">
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          className="w-full rounded-xl border border-ink/30 bg-white px-3 py-2"
          placeholder="Ask a business question"
        />
        <button
          onClick={() => askMutation.mutate(question)}
          className="rounded-xl bg-ink px-4 py-2 text-dune"
          disabled={askMutation.isPending}
        >
          {askMutation.isPending ? "Running..." : "Ask"}
        </button>
        <button
          onClick={() => initMutation.mutate()}
          className="rounded-xl bg-ember px-4 py-2 text-white"
          disabled={initMutation.isPending}
        >
          {initMutation.isPending ? "Initializing..." : "Init Schema"}
        </button>
      </section>

      {(askMutation.error || initMutation.error) && (
        <div className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          {(askMutation.error as Error | null)?.message || (initMutation.error as Error | null)?.message}
        </div>
      )}

      <section className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <ResultPanel data={result} />
        <aside className="space-y-4">
          <div className="rounded-2xl border border-ink/20 bg-white/80 p-4">
            <h3 className="font-display text-lg">LLM Provider</h3>
            {configQuery.isLoading && <p className="mt-1 text-sm">Loading config...</p>}
            {configQuery.error && <p className="mt-1 text-sm text-red-700">{configQuery.error.message}</p>}
            {configQuery.data && (
              <div className="mt-1 space-y-1 text-sm">
                <p>Provider: {configQuery.data.llm.provider}</p>
                <p>Model: {configQuery.data.llm.model}</p>
                <p>Schema: {configQuery.data.metadataSchema}</p>
                <p>Debug: {configQuery.data.debug ? "on" : "off"}</p>
              </div>
            )}
          </div>
          <div className="rounded-2xl border border-ink/20 bg-white/80 p-4">
            <h3 className="font-display text-lg">Runtime Limits</h3>
            {configQuery.data ? (
              <div className="mt-1 space-y-1 text-sm">
                <p>Max Rows: {configQuery.data.limits.maxRows}</p>
                <p>Timeout: {configQuery.data.limits.timeoutMs}ms</p>
                <p>Fallback LIMIT: {configQuery.data.limits.fallbackLimit}</p>
              </div>
            ) : (
              <p className="mt-1 text-sm">Waiting for API config...</p>
            )}
          </div>
        </aside>
      </section>
    </main>
  );
}

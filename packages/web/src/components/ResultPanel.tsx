import type { AskResponse } from "@pg-analyst/shared";

interface ResultPanelProps {
  data?: AskResponse;
}

export function ResultPanel({ data }: ResultPanelProps) {
  if (!data) {
    return <div className="rounded-2xl border border-ink/20 bg-white/70 p-4">Run a question to view SQL and results.</div>;
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-ink/20 bg-white/80 p-4">
        <h3 className="font-display text-lg">SQL Preview</h3>
        <pre className="mt-2 overflow-x-auto rounded-xl bg-ink p-3 text-sm text-dune">{data.sql}</pre>
      </section>

      <section className="rounded-2xl border border-ink/20 bg-white/80 p-4">
        <h3 className="font-display text-lg">Result ({data.execution.rowCount} rows)</h3>
        <div className="mt-2 overflow-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr>
                {Object.keys(data.execution.rows[0] ?? {}).map((key) => (
                  <th key={key} className="border-b border-ink/20 px-2 py-1 text-left font-semibold">
                    {key}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.execution.rows.map((row, idx) => (
                <tr key={idx}>
                  {Object.values(row).map((value, i) => (
                    <td key={i} className="border-b border-ink/10 px-2 py-1 align-top">
                      {String(value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-ink/20 bg-white/80 p-4">
        <h3 className="font-display text-lg">Performance Notes</h3>
        {data.performanceNotes.length === 0 ? (
          <p className="text-sm">No warnings detected.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {data.performanceNotes.map((note, idx) => (
              <li key={idx}>[{note.severity}] {note.message}</li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-ink/70">Execution time: {data.execution.executionMs}ms</p>
      </section>
    </div>
  );
}

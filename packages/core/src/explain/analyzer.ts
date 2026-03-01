import type { PerformanceNote } from "@pg-analyst/shared";

function readPlanNode(plan: any): PerformanceNote[] {
  const notes: PerformanceNote[] = [];
  if (!plan || typeof plan !== "object") {
    return notes;
  }

  const nodeType = String(plan["Node Type"] ?? "");
  const relationName = String(plan["Relation Name"] ?? "");
  const planRows = Number(plan["Plan Rows"] ?? 0);
  const totalCost = Number(plan["Total Cost"] ?? 0);

  if (nodeType === "Seq Scan" && planRows > 100000) {
    notes.push({
      severity: "warning",
      message: `Sequential scan detected on ${relationName || "a large table"} (${planRows.toLocaleString("en-US")} estimated rows).`
    });
  }

  if (nodeType === "Nested Loop" && planRows > 50000) {
    notes.push({
      severity: "warning",
      message: `Nested loop on large dataset (${planRows.toLocaleString("en-US")} estimated rows).`
    });
  }

  if (totalCost > 100000) {
    notes.push({
      severity: "info",
      message: `High estimated cost (${Math.round(totalCost).toLocaleString("en-US")}).`
    });
  }

  const subPlans = Array.isArray(plan.Plans) ? plan.Plans : [];
  for (const subPlan of subPlans) {
    notes.push(...readPlanNode(subPlan));
  }

  return notes;
}

export function analyzeExplainPlan(explainJson: unknown): PerformanceNote[] {
  if (!Array.isArray(explainJson) || explainJson.length === 0) {
    return [];
  }

  const root = (explainJson[0] as any)?.Plan;
  return readPlanNode(root);
}

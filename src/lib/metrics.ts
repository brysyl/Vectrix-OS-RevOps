import type { Run } from "./types";

export type Sentiment = "positive" | "negative" | "neutral";

export interface Kpi {
  id: string;
  label: string;
  value: string;
  /** Comparison context. A number with no context is meaningless. */
  context: string;
  delta: string;
  direction: "up" | "down" | "flat";
  sentiment: Sentiment;
}

function ratio(numerator: number, denominator: number): string {
  if (denominator === 0) return "—";
  return `${Math.round((numerator / denominator) * 100)}%`;
}

function trend(
  recent: number,
  prior: number,
  format: (value: number) => string,
  higherIsBetter = true,
): Pick<Kpi, "delta" | "direction" | "sentiment"> {
  const diff = recent - prior;
  if (diff === 0) {
    return { delta: "no change vs prior window", direction: "flat", sentiment: "neutral" };
  }
  const direction = diff > 0 ? "up" : "down";
  const better = higherIsBetter ? diff > 0 : diff < 0;
  return {
    delta: `${diff > 0 ? "+" : "−"}${format(Math.abs(diff))} vs prior window`,
    direction,
    sentiment: better ? "positive" : "negative",
  };
}

/**
 * KPIs computed from the ledger itself, with a comparison window so no card is
 * a bare number. Trend colour is accent (positive) or amber (needing
 * attention) — deliberately NOT red/green, which are reserved for the JSON
 * diff and proof states.
 */
export function computeKpis(runs: Run[]): Kpi[] {
  const ordered = runs
    .slice()
    .sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  const half = Math.floor(ordered.length / 2);
  const prior = ordered.slice(0, half);
  const recent = ordered.slice(half);

  const total = runs.length;
  const repaired = runs.filter(
    (r) => r.status === "PROVEN" && (r.proposal?.operations.length ?? 0) > 0,
  ).length;
  const proofs = runs.filter((r) => r.proof !== null);
  const verified = proofs.filter((r) => r.proof?.verification.status === "verified").length;
  const sandboxed = runs.filter((r) => r.sandbox !== null);
  const avgSandbox =
    sandboxed.length === 0
      ? 0
      : sandboxed.reduce((acc, r) => acc + (r.sandbox?.duration_ms ?? 0), 0) /
        sandboxed.length;

  const decided = runs.filter(
    (r) => r.approval !== null && (r.status === "PROVEN" || r.status === "REJECTED"),
  );
  const approved = decided.filter((r) => r.approval?.approved).length;
  const rejected = decided.length - approved;

  const last24h = runs.filter(
    (r) => Date.now() - new Date(r.created_at).getTime() < 24 * 60 * 60 * 1000,
  ).length;

  return [
    {
      id: "runs",
      label: "RUNS",
      value: String(total),
      context: `${last24h} in the last 24h`,
      ...trend(recent.length, prior.length, (v) => String(v)),
    },
    {
      id: "auto",
      label: "AUTO-REPAIRED",
      value: String(repaired),
      context: `of ${total} runs patched and sealed`,
      ...trend(
        recent.filter(
          (r) => r.status === "PROVEN" && (r.proposal?.operations.length ?? 0) > 0,
        ).length,
        prior.filter(
          (r) => r.status === "PROVEN" && (r.proposal?.operations.length ?? 0) > 0,
        ).length,
        (v) => String(v),
      ),
    },
    {
      id: "proofs",
      label: "VERIFIED PROOFS",
      value: String(verified),
      context: `of ${proofs.length} proofs issued, re-derived in-browser`,
      ...trend(
        recent.filter((r) => r.proof?.verification.status === "verified").length,
        prior.filter((r) => r.proof?.verification.status === "verified").length,
        (v) => String(v),
      ),
    },
    {
      id: "sandbox",
      label: "AVG SANDBOX TIME",
      value: avgSandbox === 0 ? "—" : `${Math.round(avgSandbox)}ms`,
      context: `across ${sandboxed.length} sandbox run${sandboxed.length === 1 ? "" : "s"}`,
      ...trend(
        recent.filter((r) => r.sandbox !== null).length,
        prior.filter((r) => r.sandbox !== null).length,
        (v) => String(v),
      ),
    },
    {
      id: "approval",
      label: "HITL APPROVAL RATE",
      value: ratio(approved, decided.length),
      context: `${approved} approved · ${rejected} rejected at the gate`,
      ...trend(
        recent.filter((r) => r.approval?.approved).length,
        prior.filter((r) => r.approval?.approved).length,
        (v) => String(v),
      ),
    },
  ];
}

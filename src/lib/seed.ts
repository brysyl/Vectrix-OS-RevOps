import { canonicalJson, sha256Hex } from "./canonical";
import { analyze } from "./engine";
import { getScenario, getSchema } from "./scenarios";
import { composeSandboxResult } from "./service";
import type {
  Approval,
  Diagnosis,
  LogLine,
  Proof,
  ProofSubject,
  Run,
  RunStatus,
  StageRecord,
} from "./types";
import { STAGE_ORDER } from "./types";
import { nowIso, uid } from "./util";

/**
 * Seeded ledger.
 *
 * The console must open onto a system that looks like it has a past, so nine
 * historical runs with mixed outcomes are materialised here. Proofs for the
 * PROVEN runs carry REAL SHA-256 digests (computed at seed time via Web
 * Crypto) chained by prev_hash, so PROOF VERIFIED is genuinely true even for
 * history the user did not produce.
 */

interface SeedSpec {
  scenario: string;
  outcome: RunStatus;
  minutes_ago: number;
  actor: string;
  note: string;
}

/** Chronological, oldest first, so the hash chain can be built in order. */
const SEED_SPECS: SeedSpec[] = [
  {
    scenario: "SCENARIO_2",
    outcome: "PROVEN",
    minutes_ago: 60 * 72,
    actor: "m.okafor",
    note: "Patch is exactly the coercion the serialiser contract requires. Approved.",
  },
  {
    scenario: "SCENARIO_4",
    outcome: "REJECTED",
    minutes_ago: 60 * 48,
    actor: "j.lindqvist",
    note: "Unwrapping a double-encoded envelope silently is too permissive. Fix the producer instead.",
  },
  {
    scenario: "SCENARIO_1",
    outcome: "PROVEN",
    minutes_ago: 60 * 27,
    actor: "gateway:auto",
    note: "No-op patch. Auto-approved under the zero-delta policy.",
  },
  {
    scenario: "SCENARIO_2",
    outcome: "PROVEN",
    minutes_ago: 60 * 22,
    actor: "m.okafor",
    note: "Amount scale change verified in the sandbox. Approved.",
  },
  {
    scenario: "SCENARIO_4",
    outcome: "FAILED",
    minutes_ago: 60 * 8,
    actor: "",
    note: "Verification could not reach the contract registry. Retry ceiling reached.",
  },
  {
    scenario: "SCENARIO_2",
    outcome: "REJECTED",
    minutes_ago: 60 * 5,
    actor: "s.reyes",
    note: "Backfilling a missing `captured` flag invents business state. Needs upstream confirmation.",
  },
  {
    scenario: "SCENARIO_1",
    outcome: "PROVEN",
    minutes_ago: 60 * 2,
    actor: "gateway:auto",
    note: "No-op patch. Nothing to reconcile.",
  },
  {
    scenario: "SCENARIO_4",
    outcome: "PROVEN",
    minutes_ago: 41,
    actor: "m.okafor",
    note: "Envelope unwrapped and remapped. Approved after reviewing the five operations.",
  },
  {
    scenario: "SCENARIO_2",
    outcome: "PROVEN",
    minutes_ago: 9,
    actor: "gateway:auto",
    note: "Four drifts reconciled against the declared schema. Auto-approved.",
  },
];

function minusMinutes(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function buildStages(
  createdAt: string,
  outcome: RunStatus,
  seedIndex: number,
): StageRecord[] {
  const durations: Record<string, number> = {
    INGEST: 96 + (seedIndex % 3) * 21,
    REASON: 392 + (seedIndex % 4) * 63,
    CONNECT: 88 + (seedIndex % 2) * 34,
    ACT: 640 + (seedIndex % 5) * 118,
  };
  let cursor = new Date(createdAt).getTime();
  return STAGE_ORDER.map((id, index) => {
    const startedAt = cursor;
    const durationMs = durations[id];
    cursor += durationMs;
    const failed = outcome === "FAILED" && id === "ACT";
    const skipped =
      outcome === "REJECTED" && (id === "CONNECT" || id === "ACT");
    return {
      id,
      state: failed ? "failed" : skipped && index > 2 ? "idle" : "done",
      startedAt: new Date(startedAt).toISOString(),
      endedAt: new Date(cursor).toISOString(),
      durationMs: skipped && index > 2 ? null : durationMs,
      note: skipped && index > 2 ? "Halted at the human gate." : null,
    } satisfies StageRecord;
  });
}

function buildLog(
  createdAt: string,
  scenarioId: string,
  outcome: RunStatus,
  diagnosis: Diagnosis,
  opCount: number,
): LogLine[] {
  const base = new Date(createdAt).getTime();
  const at = (offset: number): string => new Date(base + offset).toISOString();
  const lines: Array<[number, LogLine["level"], LogLine["stage"], string]> = [
    [0, "info", "INGEST", `POST /webhook-ingest  ·  source=SEED  ·  scenario=${scenarioId}`],
    [12, "info", "INGEST", "payload stored in ingest_events, run row created (DRAFT)"],
    [96, "info", "REASON", "orchestrate stage=reason dispatched"],
    [188, "info", "REASON", `diagnosis engine=${diagnosis.engine} · violation_type=${diagnosis.violation_type}`],
    [238, "warn", "REASON", diagnosis.drift_path ? `drift_path=${diagnosis.drift_path}` : "no drift detected across all declared fields"],
    [392, "ok", "REASON", `proposal built · ${opCount} operation${opCount === 1 ? "" : "s"}`],
    [480, "info", "CONNECT", "capability resolved → sandcovery:exec, single-use token minted"],
    [568, "info", "ACT", "POST /sandcovery-execute  ·  slug=sandcovery/2x4  ·  timeout_seconds=60"],
  ];

  if (outcome === "FAILED") {
    lines.push([640, "error", "ACT", "verify step exited 1 · ETIMEDOUT reaching the contract registry"]);
    lines.push([820, "warn", "ACT", "retry 1 of 2 — re-proposing with a hardened retry stamp"]);
    lines.push([1460, "error", "ACT", "retry ceiling reached. Run marked FAILED; no proof issued."]);
  } else {
    lines.push([640, "ok", "ACT", `exit_code=0 · stdout captured · sandbox destroyed`]);
    lines.push([700, "info", "ACT", "pipeline halted at the human approval gate"]);
    if (outcome === "REJECTED") {
      lines.push([760, "warn", "ACT", "REJECTED by operator. No proof issued; no row written to audit_proofs."]);
    } else {
      lines.push([760, "ok", "ACT", "APPROVED · POST /audit-proof"]);
      lines.push([900, "ok", "ACT", "proof issued · client re-derived the digest and it matched"]);
    }
  }

  return lines.map(([offset, level, stage, text]) => ({
    id: uid("log"),
    ts: at(offset),
    level,
    stage,
    text,
  }));
}

export async function buildSeedRuns(): Promise<Run[]> {
  const runs: Run[] = [];
  let prevHash: string | null = null;

  for (let index = 0; index < SEED_SPECS.length; index += 1) {
    const spec = SEED_SPECS[index];
    const scenario = getScenario(spec.scenario);
    if (!scenario) continue;
    const schema = getSchema(scenario.schema_id);
    const createdAt = minusMinutes(spec.minutes_ago);
    const runId = `run_seed${String(index + 1).padStart(2, "0")}`;

    const analysis = analyze(scenario.payload, schema);
    const opCount = analysis.proposal.operations.length;

    const sandbox =
      spec.outcome === "FAILED"
        ? null
        : composeSandboxResult({
            run_id: runId,
            proposal: analysis.proposal,
            schema,
            exit_code: 0,
            duration_ms: 610 + (index % 5) * 147,
            mode: "SIMULATION",
          });

    const approval: Approval | null =
      spec.outcome === "REJECTED"
        ? {
            approved: false,
            actor: spec.actor,
            at: new Date(new Date(createdAt).getTime() + 760).toISOString(),
            note: spec.note,
          }
        : spec.outcome === "PROVEN" || spec.outcome === "EXECUTED"
          ? {
              approved: true,
              actor: spec.actor,
              at: new Date(new Date(createdAt).getTime() + 760).toISOString(),
              note: spec.note,
            }
          : null;

    let proof: Proof | null = null;
    if (spec.outcome === "PROVEN" && sandbox) {
      const subject: ProofSubject = {
        run_id: runId,
        created_at: createdAt,
        scenario: scenario.id,
        source: "SEED",
        mode: "SIMULATION",
        schema_id: schema.id,
        input_payload: scenario.payload,
        diagnosis: analysis.diagnosis,
        proposed_patch: analysis.proposal,
        verification: {
          provider: sandbox.provider,
          sandbox_id: sandbox.sandbox_id,
          exit_code: sandbox.exit_code,
          duration_ms: sandbox.duration_ms,
          timeout_seconds: sandbox.timeout_seconds,
          stdout: sandbox.stdout,
          stderr: sandbox.stderr,
        },
        approval,
        prev_hash: prevHash,
        algorithm: "SHA-256",
      };
      const canonical = canonicalJson(subject);
      const hash = (await sha256Hex(canonical)) ?? "";
      proof = {
        algorithm: "SHA-256",
        proof_hash: hash,
        canonical_json: canonical,
        created_at: new Date(new Date(createdAt).getTime() + 900).toISOString(),
        prev_hash: prevHash,
        verification: hash
          ? {
              status: "verified",
              recomputed: hash,
              checked_at: nowIso(),
              note: null,
            }
          : {
              status: "unavailable",
              recomputed: null,
              checked_at: nowIso(),
              note: "Digest could not be computed at seed time.",
            },
      };
      prevHash = hash;
    }

    runs.push({
      id: runId,
      created_at: createdAt,
      scenario: scenario.id,
      scenario_label: scenario.short,
      source: "SEED",
      status: spec.outcome,
      mode: "SIMULATION",
      schema_id: schema.id,
      payload: scenario.payload,
      stages: buildStages(createdAt, spec.outcome, index),
      log: buildLog(createdAt, scenario.id, spec.outcome, analysis.diagnosis, opCount),
      diagnosis: analysis.diagnosis,
      proposal: spec.outcome === "REJECTED" ? null : analysis.proposal,
      sandbox,
      approval,
      proof,
      retries: spec.outcome === "FAILED" ? 2 : 0,
      error:
        spec.outcome === "FAILED"
          ? "Verification could not reach the contract registry. Retry ceiling reached; the run was not sealed."
          : null,
      connector_id: scenario.connector_id,
    });
  }

  // Newest first for display.
  return runs.slice().reverse();
}

import { create } from "zustand";
import { shortHash } from "../lib/canonical";
import { getScenario, getSchema } from "../lib/scenarios";
import {
  SANDBOX_SLUG,
  SANDBOX_TIMEOUT_SECONDS,
  auditProof,
  ingestWebhook,
  orchestrate,
  sandboxExecute,
} from "../lib/service";
import type {
  Approval,
  ConnectorId,
  LogLevel,
  ProofSubject,
  Run,
  RunSource,
  RunStatus,
  StageId,
  StageState,
} from "../lib/types";
import { STAGE_ORDER } from "../lib/types";
import { nowIso, sleep, uid } from "../lib/util";

const STORAGE_KEY = "vectrix.ledger.v1";
const RETRY_CEILING = 2;

export interface ToastMessage {
  id: string;
  kind: "ok" | "warn" | "error" | "info";
  title: string;
  body: string | null;
}

interface Persisted {
  version: 1;
  seeded: boolean;
  runs: Run[];
}

interface VectrixState {
  hydrated: boolean;
  runs: Run[];
  selectedRunId: string | null;
  running: boolean;
  forceFailure: boolean;
  payloadDraft: string;
  payloadError: string | null;
  toast: ToastMessage | null;
  keysOpen: boolean;
  clearOpen: boolean;

  hydrate: () => Promise<void>;
  selectRun: (id: string | null) => void;
  runScenario: (scenarioId: string) => Promise<void>;
  runCustom: (source?: RunSource) => Promise<void>;
  approve: (note: string) => Promise<void>;
  reject: (note: string) => Promise<void>;
  clearLedger: () => void;
  setForceFailure: (value: boolean) => void;
  setPayloadDraft: (value: string) => void;
  setKeysOpen: (open: boolean) => void;
  setClearOpen: (open: boolean) => void;
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: () => void;
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

function load(): Persisted | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Persisted;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.runs)) return null;
    return parsed;
  } catch {
    return null;
  }
}

let saveTimer: number | null = null;
function scheduleSave(runs: Run[]): void {
  if (saveTimer !== null) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      const payload: Persisted = { version: 1, seeded: true, runs };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* quota or private mode — the in-memory ledger still works */
    }
  }, 150);
}

/* ------------------------------------------------------------------ */
/* Run mutators                                                        */
/* ------------------------------------------------------------------ */

type SetFn = (
  partial:
    | Partial<VectrixState>
    | ((state: VectrixState) => Partial<VectrixState>),
) => void;

function updateRun(set: SetFn, runId: string, updater: (run: Run) => Run): void {
  set((state) => ({
    runs: state.runs.map((run) => (run.id === runId ? updater(run) : run)),
  }));
}

function addLog(
  set: SetFn,
  runId: string,
  level: LogLevel,
  stage: StageId,
  text: string,
): void {
  updateRun(set, runId, (run) => ({
    ...run,
    log: [...run.log, { id: uid("log"), ts: nowIso(), level, stage, text }],
  }));
}

function beginStage(set: SetFn, runId: string, stage: StageId): void {
  updateRun(set, runId, (run) => ({
    ...run,
    stages: run.stages.map((record) =>
      record.id === stage
        ? {
            ...record,
            state: "active",
            startedAt: nowIso(),
            endedAt: null,
            durationMs: null,
            note: null,
          }
        : record,
    ),
  }));
}

function endStage(
  set: SetFn,
  runId: string,
  stage: StageId,
  state: StageState,
  note: string | null,
): void {
  updateRun(set, runId, (run) => ({
    ...run,
    stages: run.stages.map((record) => {
      if (record.id !== stage) return record;
      const startedAt = record.startedAt ?? nowIso();
      // Duration is a real measurement of elapsed wall time, not a decoration.
      const durationMs = Date.now() - new Date(startedAt).getTime();
      return { ...record, state, endedAt: nowIso(), durationMs, note };
    }),
  }));
}

function freshStages() {
  return STAGE_ORDER.map((id) => ({
    id,
    state: "idle" as StageState,
    startedAt: null,
    endedAt: null,
    durationMs: null,
    note: null,
  }));
}

function lastProofHash(runs: Run[], excludeId: string): string | null {
  const withProof = runs
    .filter((run) => run.id !== excludeId && run.proof && run.proof.proof_hash)
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  return withProof[0]?.proof?.proof_hash ?? null;
}

function firstLine(text: string): string {
  return text.split("\n")[0] ?? "";
}

function inferSchemaId(payload: unknown): string {
  if (payload !== null && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (record.data !== undefined) return "stripe.charge.settled.v2024-06-20";
  }
  return "settlement.completed.v1";
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

let hydrating: Promise<void> | null = null;
let toastTimer: number | null = null;

const sampleDraft = JSON.stringify(
  getScenario("SCENARIO_2")?.payload ?? {},
  null,
  2,
);

export const useVectrix = create<VectrixState>((set, get) => {
  /* ---- the pipeline: INGEST → REASON → CONNECT → ACT, then HALT ---- */
  async function runPipeline(input: {
    payload: unknown;
    scenarioId: string;
    schemaId: string;
    connectorId: ConnectorId;
    source: RunSource;
    label: string;
  }): Promise<void> {
    const { payload, scenarioId, schemaId, connectorId, source, label } = input;
    const schema = getSchema(schemaId);
    set({ running: true, payloadError: null });

    const ingest = await ingestWebhook({ payload, source, scenario: scenarioId });
    const runId = ingest.run_id;

    const initial: Run = {
      id: runId,
      created_at: ingest.received_at,
      scenario: scenarioId,
      scenario_label: label,
      source,
      status: "DRAFT",
      mode: ingest.mode,
      schema_id: schemaId,
      payload,
      stages: freshStages(),
      log: [],
      diagnosis: null,
      proposal: null,
      sandbox: null,
      approval: null,
      proof: null,
      retries: 0,
      error: null,
      connector_id: connectorId,
    };
    set((state) => ({ runs: [initial, ...state.runs], selectedRunId: runId }));

    /* ---- INGEST ---- */
    beginStage(set, runId, "INGEST");
    addLog(
      set,
      runId,
      "info",
      "INGEST",
      `POST /webhook-ingest · source=${source} · scenario=${scenarioId}`,
    );
    await sleep(170);
    addLog(
      set,
      runId,
      "ok",
      "INGEST",
      `run opened · ${runId} · mode=${ingest.mode}`,
    );
    endStage(
      set,
      runId,
      "INGEST",
      "done",
      `${new TextEncoder().encode(JSON.stringify(payload)).length} bytes`,
    );

    /* ---- REASON ---- */
    updateRun(set, runId, (run) => ({ ...run, status: "REASONING" }));
    beginStage(set, runId, "REASON");
    addLog(
      set,
      runId,
      "info",
      "REASON",
      `POST /orchestrate · stage=reason · schema=${schemaId}`,
    );
    const reasoned = await orchestrate({
      run_id: runId,
      payload,
      schema,
      iteration: 0,
    });
    addLog(
      set,
      runId,
      "info",
      "REASON",
      `diagnosis engine=${reasoned.diagnosis.engine} · violation_type=${reasoned.diagnosis.violation_type} · confidence=${reasoned.diagnosis.confidence.toFixed(2)}`,
    );
    addLog(
      set,
      runId,
      reasoned.diagnosis.drift_path ? "warn" : "ok",
      "REASON",
      reasoned.diagnosis.drift_path
        ? `drift_path=$.${reasoned.diagnosis.drift_path}`
        : "no drift across all declared fields",
    );
    addLog(
      set,
      runId,
      "ok",
      "REASON",
      `proposal built · ${reasoned.proposal.operations.length} operation${reasoned.proposal.operations.length === 1 ? "" : "s"}`,
    );
    endStage(
      set,
      runId,
      "REASON",
      "done",
      reasoned.diagnosis.violation_type === "NONE"
        ? "no drift"
        : `${reasoned.diagnosis.violation_type}`,
    );
    updateRun(set, runId, (run) => ({
      ...run,
      diagnosis: reasoned.diagnosis,
      proposal: reasoned.proposal,
      mode: reasoned.mode === "LIVE" ? "LIVE" : run.mode,
    }));

    /* ---- CONNECT ---- */
    updateRun(set, runId, (run) => ({ ...run, status: "PROPOSED" }));
    beginStage(set, runId, "CONNECT");
    addLog(
      set,
      runId,
      "info",
      "CONNECT",
      `capability resolved → sandcovery:exec · single-use token minted for ${runId}`,
    );
    await sleep(310);
    endStage(set, runId, "CONNECT", "done", "scoped token minted");

    /* ---- ACT (with the bounded retry path) ---- */
    let proposal = reasoned.proposal;
    let retries = 0;
    let liveMode = reasoned.mode;

    for (;;) {
      updateRun(set, runId, (run) => ({ ...run, status: "EXECUTING" }));
      beginStage(set, runId, "ACT");
      addLog(
        set,
        runId,
        "info",
        "ACT",
        `POST /sandcovery-execute · slug=${SANDBOX_SLUG} · ttl_seconds=600 · timeout_seconds=${SANDBOX_TIMEOUT_SECONDS} · idempotency_key=${runId}`,
      );

      const sandbox = await sandboxExecute({
        run_id: runId,
        proposal,
        schema,
        force_failure: get().forceFailure,
        attempt: retries + 1,
      });
      if (sandbox.mode === "LIVE") liveMode = "LIVE";

      updateRun(set, runId, (run) => ({
        ...run,
        sandbox,
        retries,
        mode: liveMode === "LIVE" ? "LIVE" : run.mode,
      }));

      if (sandbox.exit_code === 0) {
        addLog(
          set,
          runId,
          "ok",
          "ACT",
          `exit_code=0 · ${sandbox.duration_ms}ms · sandbox ${sandbox.sandbox_id} destroyed`,
        );
        endStage(set, runId, "ACT", "done", "exit 0");
        break;
      }

      addLog(
        set,
        runId,
        "error",
        "ACT",
        `exit_code=${sandbox.exit_code} · ${firstLine(sandbox.stderr)}`,
      );

      if (retries >= RETRY_CEILING) {
        endStage(set, runId, "ACT", "failed", `exit ${sandbox.exit_code}`);
        updateRun(set, runId, (run) => ({
          ...run,
          status: "FAILED",
          retries,
          error:
            "Verification failed after the retry ceiling was reached, so the run was not sealed. No proof was issued.",
        }));
        addLog(
          set,
          runId,
          "error",
          "ACT",
          `retry ceiling (${RETRY_CEILING}) reached · run marked FAILED · no proof issued`,
        );
        set({ running: false });
        get().pushToast({
          kind: "error",
          title: "Verification failed",
          body: "The sandbox never returned a clean exit code, so this run was not sealed. Nothing was applied and no proof was written.",
        });
        return;
      }

      retries += 1;
      addLog(
        set,
        runId,
        "warn",
        "ACT",
        `retry ${retries} of ${RETRY_CEILING} · re-proposing with a hardened retry stamp`,
      );
      const reproposed = await orchestrate({
        run_id: runId,
        payload,
        schema,
        iteration: retries,
      });
      proposal = reproposed.proposal;
      updateRun(set, runId, (run) => ({
        ...run,
        proposal,
        retries,
        diagnosis: reproposed.diagnosis,
      }));
      await sleep(280);
    }

    /* ---- HALT: the human gate. Nothing is applied from here. ---- */
    updateRun(set, runId, (run) => ({ ...run, status: "AWAITING_APPROVAL" }));
    addLog(
      set,
      runId,
      "info",
      "ACT",
      "pipeline halted at the human approval gate — no patch applied, no proof issued",
    );
    set({ running: false });
    get().pushToast({
      kind: "info",
      title: "Awaiting your approval",
      body: "The patch verified in the sandbox. Review the diff and decide — nothing is applied until you approve.",
    });
  }

  return {
    hydrated: false,
    runs: [],
    selectedRunId: null,
    running: false,
    forceFailure: false,
    payloadDraft: sampleDraft,
    payloadError: null,
    toast: null,
    keysOpen: false,
    clearOpen: false,

    async hydrate() {
      if (get().hydrated) return;
      if (hydrating) return hydrating;
      hydrating = (async () => {
        const cached = load();
        if (cached) {
          set({
            runs: cached.runs,
            selectedRunId: cached.runs[0]?.id ?? null,
            hydrated: true,
          });
          return;
        }
        const { buildSeedRuns } = await import("../lib/seed");
        const seeded = await buildSeedRuns();
        set({
          runs: seeded,
          selectedRunId: seeded[0]?.id ?? null,
          hydrated: true,
        });
      })();
      await hydrating;
      hydrating = null;
    },

    selectRun(id) {
      set({ selectedRunId: id });
    },

    async runScenario(scenarioId) {
      const scenario = getScenario(scenarioId);
      if (!scenario) return;
      set({ payloadDraft: JSON.stringify(scenario.payload, null, 2) });
      await runPipeline({
        payload: scenario.payload,
        scenarioId: scenario.id,
        schemaId: scenario.schema_id,
        connectorId: scenario.connector_id,
        source: "UI",
        label: scenario.short,
      });
    },

    async runCustom(source) {
      const draft = get().payloadDraft;
      if (draft.trim().length === 0) {
        set({
          payloadError:
            "There's nothing to ingest yet — paste a JSON payload or run one of the scenarios.",
        });
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(draft);
      } catch (error) {
        set({
          payloadError: `That isn't valid JSON — ${
            error instanceof Error ? firstLine(error.message) : "check the syntax"
          }. Look for a missing brace, a trailing comma, or unquoted keys.`,
        });
        return;
      }
      const schemaId = inferSchemaId(parsed);
      const viaWebhook = source === "WEBHOOK";
      await runPipeline({
        payload: parsed,
        scenarioId: viaWebhook ? "WEBHOOK" : "CUSTOM",
        schemaId,
        connectorId: "webhook",
        source: viaWebhook ? "WEBHOOK" : "UI",
        label: viaWebhook ? "Webhook payload" : "Custom payload",
      });
    },

    async approve(note) {
      const state = get();
      const run = state.runs.find((item) => item.id === state.selectedRunId);
      if (!run || !run.sandbox || state.running) return;
      if (run.status !== "AWAITING_APPROVAL") return;

      set({ running: true });
      const approval: Approval = {
        approved: true,
        actor: "operator",
        at: nowIso(),
        note: note.trim() || "Approved at the human gate.",
      };
      updateRun(set, run.id, (item) => ({
        ...item,
        approval,
        status: "EXECUTED" as RunStatus,
      }));
      addLog(set, run.id, "ok", "ACT", "APPROVED · POST /audit-proof");

      const subject: ProofSubject = {
        run_id: run.id,
        created_at: run.created_at,
        scenario: run.scenario,
        source: run.source,
        mode: run.mode,
        schema_id: run.schema_id,
        input_payload: run.payload,
        diagnosis: run.diagnosis,
        proposed_patch: run.proposal,
        verification: {
          provider: run.sandbox.provider,
          sandbox_id: run.sandbox.sandbox_id,
          exit_code: run.sandbox.exit_code,
          duration_ms: run.sandbox.duration_ms,
          timeout_seconds: run.sandbox.timeout_seconds,
          stdout: run.sandbox.stdout,
          stderr: run.sandbox.stderr,
        },
        approval,
        prev_hash: lastProofHash(state.runs, run.id),
        algorithm: "SHA-256",
      };

      const proof = await auditProof(subject);
      updateRun(set, run.id, (item) => ({
        ...item,
        proof,
        status: "PROVEN" as RunStatus,
      }));

      if (proof.verification.status === "verified") {
        addLog(
          set,
          run.id,
          "ok",
          "ACT",
          `proof issued · ${shortHash(proof.proof_hash)} · client re-derived the digest and it matched`,
        );
      } else if (proof.verification.status === "mismatch") {
        addLog(
          set,
          run.id,
          "error",
          "ACT",
          "digest mismatch — the browser re-derivation does not match the issued hash. Treat this proof as untrusted.",
        );
      } else {
        addLog(
          set,
          run.id,
          "warn",
          "ACT",
          "digest could not be computed in this context; the canonical record is preserved verbatim.",
        );
      }

      set({ running: false });
      get().pushToast({
        kind: proof.verification.status === "verified" ? "ok" : "warn",
        title:
          proof.verification.status === "verified"
            ? "Run sealed"
            : "Sealed without a verified digest",
        body:
          proof.verification.status === "verified"
            ? `SHA-256 ${shortHash(proof.proof_hash)} — re-derived independently in your browser and it matched.`
            : (proof.verification.note ??
              "The run was sealed, but the digest could not be re-derived here."),
      });
    },

    async reject(note) {
      const state = get();
      const run = state.runs.find((item) => item.id === state.selectedRunId);
      if (!run || run.status !== "AWAITING_APPROVAL") return;

      const approval: Approval = {
        approved: false,
        actor: "operator",
        at: nowIso(),
        note: note.trim() || "Rejected at the human gate.",
      };
      updateRun(set, run.id, (item) => ({
        ...item,
        approval,
        status: "REJECTED" as RunStatus,
      }));
      addLog(
        set,
        run.id,
        "warn",
        "ACT",
        "REJECTED by operator · audit_proofs untouched · nothing applied",
      );
      get().pushToast({
        kind: "warn",
        title: "Rejected — nothing applied",
        body: "The run terminated at the gate. No proof was written to the ledger.",
      });
    },

    clearLedger() {
      set({ runs: [], selectedRunId: null, clearOpen: false });
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ version: 1, seeded: true, runs: [] } satisfies Persisted),
        );
      } catch {
        /* ignore */
      }
      get().pushToast({
        kind: "info",
        title: "Ledger cleared",
        body: "Every run and proof is gone from local storage. The next run starts a fresh chain.",
      });
    },

    setForceFailure(value) {
      set({ forceFailure: value });
    },

    setPayloadDraft(value) {
      set({ payloadDraft: value, payloadError: null });
    },

    setKeysOpen(open) {
      set({ keysOpen: open });
    },

    setClearOpen(open) {
      set({ clearOpen: open });
    },

    pushToast(toast) {
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      set({ toast: { ...toast, id: uid("toast") } });
      toastTimer = window.setTimeout(() => set({ toast: null }), 6000);
    },

    dismissToast() {
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      set({ toast: null });
    },
  };
});

/* Persist the ledger whenever the runs change. */
useVectrix.subscribe((state, previous) => {
  if (state.runs === previous.runs) return;
  if (!state.hydrated) return;
  scheduleSave(state.runs);
});

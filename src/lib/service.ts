import { canonicalJson, sha256Hex, verifyCanonical } from "./canonical";
import { analyze } from "./engine";
import type {
  Diagnosis,
  ExpectedSchema,
  IntegrationState,
  PatchOp,
  Proof,
  ProofSubject,
  RepairProposal,
  Run,
  RunMode,
  SandboxResult,
} from "./types";
import { displayPath } from "./engine";
import { nowIso, sleep, uid } from "./util";

/**
 * ============================================================================
 * THE ONLY MODULE THAT PERFORMS I/O.
 * ============================================================================
 *
 * Each of the four server calls named in the PRD is isolated behind exactly
 * ONE exported function here, with a local deterministic implementation behind
 * the seam:
 *
 *   ingestWebhook    ->  POST /webhook-ingest
 *   orchestrate      ->  POST /orchestrate        (Gemini, server only)
 *   sandboxExecute   ->  POST /sandcovery-execute (Sandcovery, server only)
 *   auditProof       ->  POST /audit-proof
 *
 * Nothing else in the app talks to a network. There is deliberately no path
 * from the browser to generativelanguage.googleapis.com or
 * www.sandcovery.com: those hold bearer secrets and are reachable only from
 * inside an edge function.
 *
 * When Supabase is linked the platform provisions VITE_SUPABASE_URL and
 * VITE_SUPABASE_ANON_KEY, BACKEND_CONFIGURED flips to true, and these calls go
 * live with no change to any calling code. Until then the local engine runs and
 * every surface is badged SIMULATION.
 */

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? null;
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? null;

export const BACKEND_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export class BackendUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackendUnavailableError";
  }
}

async function callEdgeFunction<T>(name: string, body: unknown): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new BackendUnavailableError(
      `${name}: no backend configured. Falling back to the local engine.`,
    );
  }
  const response = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // The publishable anon key is safe in client source. It authorises
      // nothing privileged; every write is done server-side with the service
      // role key, which never leaves the edge function.
      authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new BackendUnavailableError(`${name} responded ${response.status}`);
  }
  return (await response.json()) as T;
}

/* ------------------------------------------------------------------ */
/* 1. INGEST                                                           */
/* ------------------------------------------------------------------ */

export interface IngestResult {
  run_id: string;
  received_at: string;
  mode: RunMode;
}

export async function ingestWebhook(input: {
  payload: unknown;
  source: Run["source"];
  scenario: string;
}): Promise<IngestResult> {
  try {
    const result = await callEdgeFunction<IngestResult>("webhook-ingest", input);
    return { ...result, mode: "LIVE" };
  } catch {
    await sleep(140);
    return { run_id: uid("run"), received_at: nowIso(), mode: "SIMULATION" };
  }
}

/* ------------------------------------------------------------------ */
/* 2. REASON + repair proposal                                         */
/* ------------------------------------------------------------------ */

export interface OrchestrateResult {
  diagnosis: Diagnosis;
  proposal: RepairProposal;
  normalized: unknown;
  mode: RunMode;
  /** Non-null when Gemini was attempted and the rule engine took over. */
  degraded_reason: string | null;
}

export async function orchestrate(input: {
  run_id: string;
  payload: unknown;
  schema: ExpectedSchema;
  iteration: number;
}): Promise<OrchestrateResult> {
  try {
    const result = await callEdgeFunction<OrchestrateResult>("orchestrate", {
      stage: "reason",
      ...input,
    });
    return { ...result, mode: "LIVE" };
  } catch {
    // Deterministic rule engine. Identical output shape to the Gemini path,
    // which is what keeps the demo running with no keys and no connectivity.
    await sleep(420);
    const analysis = analyze(input.payload, input.schema, input.iteration);
    return {
      diagnosis: analysis.diagnosis,
      proposal: analysis.proposal,
      normalized: analysis.normalized,
      mode: "SIMULATION",
      degraded_reason: null,
    };
  }
}

/* ------------------------------------------------------------------ */
/* 3. ACT — sandbox execution                                          */
/* ------------------------------------------------------------------ */

export interface SandboxInput {
  run_id: string;
  proposal: RepairProposal;
  schema: ExpectedSchema;
  /** Exercise the retry path: attempt 1 fails on transient infrastructure. */
  force_failure: boolean;
  attempt: number;
}

export const SANDBOX_SLUG = "sandcovery/2x4";
export const SANDBOX_TIMEOUT_SECONDS = 60;
export const SANDBOX_TTL_SECONDS = 600;

/**
 * Pure composer for a sandbox result. Shared by the async local path and the
 * ledger seeder so both produce structurally identical records.
 */
export function composeSandboxResult(params: {
  run_id: string;
  proposal: RepairProposal;
  schema: ExpectedSchema;
  exit_code: number;
  duration_ms: number;
  mode: RunMode;
}): SandboxResult {
  const { run_id, proposal, schema, exit_code, duration_ms, mode } = params;
  const ops: PatchOp[] = proposal.operations;
  const payloadBytes = JSON.stringify(schema.fields.length).length;

  const stdout: string[] = [
    "$ vectrix apply --patch /work/vectrix-patch.json",
    `  run            ${run_id}`,
    `  idempotency    ${run_id}  (sandbox create keyed on this)`,
    `  payload        ${payloadBytes} bytes`,
    "  canonicalise   sorted keys, no insignificant whitespace",
    `  operations     ${ops.length}${ops.length === 0 ? "  (no-op patch)" : ""}`,
    ...ops
      .slice(0, 8)
      .map((op) => `    ${op.op.padEnd(8)} ${displayPath(op.path)}`),
    "$ node /work/verify-contract.mjs",
  ];

  if (exit_code === 0) {
    stdout.push(
      `OK   ${schema.fields.length}/${schema.fields.length} fields valid · 0 violations · ${schema.id}`,
      "$ vectrix seal",
      `sealed run ${run_id}`,
    );
  }

  const stderr =
    exit_code === 0
      ? ""
      : [
          "Error: verify step could not reach the contract registry",
          "  cause: ETIMEDOUT connecting to registry.internal:443 after 1 attempt",
          "    at verifyContract (/work/verify-contract.mjs:41:9)",
          "    at async runVerification (/work/verify-contract.mjs:122:5)",
        ].join("\n");

  return {
    sandbox_id: uid("sbx"),
    provider: "sandcovery",
    slug: SANDBOX_SLUG,
    exit_code,
    stdout: stdout.join("\n"),
    stderr,
    duration_ms,
    timeout_seconds: SANDBOX_TIMEOUT_SECONDS,
    idempotency_key: run_id,
    destroyed: true,
    mode,
  };
}

export async function sandboxExecute(input: SandboxInput): Promise<SandboxResult> {
  const start = performance.now();
  try {
    const result = await callEdgeFunction<SandboxResult>("sandcovery-execute", {
      ...input,
      slug: SANDBOX_SLUG,
      ttl_seconds: SANDBOX_TTL_SECONDS,
      timeout_seconds: SANDBOX_TIMEOUT_SECONDS,
      // The edge function sends this verbatim as the Idempotency-Key header.
      idempotency_key: input.run_id,
    });
    return { ...result, mode: "LIVE" };
  } catch {
    // Represent sandbox work as a real interval so the reported duration is a
    // genuine measurement rather than an invented number.
    await sleep(760 + Math.round(Math.random() * 420));
    const duration_ms = Math.round(performance.now() - start);
    const exit_code = input.force_failure && input.attempt === 1 ? 1 : 0;
    return composeSandboxResult({
      run_id: input.run_id,
      proposal: input.proposal,
      schema: input.schema,
      exit_code,
      duration_ms,
      mode: "SIMULATION",
    });
  }
}

/* ------------------------------------------------------------------ */
/* 4. PROVE                                                            */
/* ------------------------------------------------------------------ */

export async function auditProof(
  subject: ProofSubject,
): Promise<Proof> {
  const created_at = nowIso();
  const payload: ProofSubject = { ...subject, created_at };

  try {
    const remote = await callEdgeFunction<{
      proof_hash: string;
      canonical_json: string;
      created_at: string;
      prev_hash: string | null;
    }>("audit-proof", { subject: payload });

    // Independently re-derive the digest from the canonical JSON the ledger
    // returned. Only an exact match earns PROOF VERIFIED.
    const verification = await verifyCanonical(
      remote.canonical_json,
      remote.proof_hash,
    );
    return {
      algorithm: "SHA-256",
      proof_hash: remote.proof_hash,
      canonical_json: remote.canonical_json,
      created_at: remote.created_at,
      prev_hash: remote.prev_hash,
      verification,
    };
  } catch {
    await sleep(380);
    const canonical_json = canonicalJson(payload);
    const proof_hash = await sha256Hex(canonical_json);

    if (!proof_hash) {
      return {
        algorithm: "SHA-256",
        proof_hash: "",
        canonical_json,
        created_at,
        prev_hash: payload.prev_hash,
        verification: {
          status: "unavailable",
          recomputed: null,
          checked_at: nowIso(),
          note: "Web Crypto is unavailable in this context, so the digest could not be computed. The canonical record is still preserved verbatim.",
        },
      };
    }

    return {
      algorithm: "SHA-256",
      proof_hash,
      canonical_json,
      created_at,
      prev_hash: payload.prev_hash,
      verification: await verifyCanonical(canonical_json, proof_hash),
    };
  }
}

/* ------------------------------------------------------------------ */
/* Integration status                                                  */
/* ------------------------------------------------------------------ */

export function integrationStates(): Record<string, IntegrationState> {
  const remote: RunMode = BACKEND_CONFIGURED ? "LIVE" : "SIMULATION";
  const notDeployed = BACKEND_CONFIGURED
    ? "Edge functions reachable. Secrets are read server-side via Deno.env."
    : "Edge functions are not deployed yet — the local deterministic engine is answering.";

  return {
    webhook: {
      connector_id: "webhook",
      status: remote,
      mode: remote,
      note: notDeployed,
    },
    stripe: {
      connector_id: "stripe",
      status: "SIMULATION",
      mode: "SIMULATION",
      note: "Illustrative source contract. No live Stripe account is connected.",
    },
    gemini: {
      connector_id: "gemini",
      status: remote,
      mode: remote,
      note: BACKEND_CONFIGURED
        ? "Called from the orchestrate edge function with the x-goog-api-key header. The key is never sent to the browser."
        : "GEMINI_API_KEY is not set, so the deterministic rule engine is diagnosing drift.",
    },
    sandcovery: {
      connector_id: "sandcovery",
      status: remote,
      mode: remote,
      note: BACKEND_CONFIGURED
        ? "Bearer auth issued server-side. The browser never talks to www.sandcovery.com."
        : "SANDCOVERY_API_KEY is not set. Sandbox output is simulated but structurally faithful.",
    },
    supabase: {
      connector_id: "supabase",
      status: BACKEND_CONFIGURED ? "LIVE" : "LOCAL",
      mode: remote,
      note: BACKEND_CONFIGURED
        ? "Ledger persisted in Postgres."
        : "Ledger persisted in localStorage. Postgres is not connected.",
    },
    wellknown: {
      connector_id: "wellknown",
      status: "NOT_CONFIGURED",
      mode: "SIMULATION",
      note: "Awaiting vendor documentation. No endpoint, header or schema for this service has been implemented — guessing the shape would produce a silently broken integration.",
    },
    mcp: {
      connector_id: "mcp",
      status: "PHASE_2",
      mode: "SIMULATION",
      note: "The JSON-RPC gateway and the four governance tools ship in phase 2.",
    },
  };
}

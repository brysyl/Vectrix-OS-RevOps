/**
 * Vectrix OS — shared domain types.
 *
 * These mirror the shapes the four Supabase Edge Functions return, so the
 * client code does not change when the local deterministic backend is swapped
 * for the real one.
 */

export type StageId = "INGEST" | "REASON" | "CONNECT" | "ACT";

export const STAGE_ORDER: StageId[] = ["INGEST", "REASON", "CONNECT", "ACT"];

export type StageState = "idle" | "active" | "done" | "failed";

export type RunStatus =
  | "DRAFT"
  | "REASONING"
  | "PROPOSED"
  | "EXECUTING"
  | "AWAITING_APPROVAL"
  | "EXECUTED"
  | "PROVEN"
  | "REJECTED"
  | "FAILED";

export type RunSource = "UI" | "WEBHOOK" | "SEED";

/** LIVE = a real remote backend answered. SIMULATION = the local engine did. */
export type RunMode = "LIVE" | "SIMULATION";

export interface StageRecord {
  id: StageId;
  state: StageState;
  startedAt: string | null;
  endedAt: string | null;
  durationMs: number | null;
  note: string | null;
}

export type LogLevel = "info" | "ok" | "warn" | "error";

export interface LogLine {
  id: string;
  ts: string;
  level: LogLevel;
  stage: StageId;
  text: string;
}

export type ViolationCode =
  | "DOUBLE_ENCODED_PAYLOAD"
  | "FIELD_RENAMED"
  | "MISSING_REQUIRED_FIELD"
  | "FIELD_TYPE_DRIFT"
  | "ENUM_CASE_DRIFT"
  | "COERCIBLE_STRING";

export interface Diagnosis {
  /** The highest-priority violation found, or NONE for a clean payload. */
  violation_type: ViolationCode | "NONE";
  /** Exact JSON path that drifted, e.g. "data.object.amount". Null when clean. */
  drift_path: string | null;
  root_cause: string;
  confidence: number;
  evidence: string[];
  /** Which engine produced this: the LLM or the deterministic rule engine. */
  engine: "gemini" | "rules";
  /** Set when Gemini was attempted and fell back, so the UI can surface it. */
  degraded_reason: string | null;
}

export interface PatchOp {
  op: "add" | "replace" | "remove";
  /** Dotted path WITHOUT a leading "$" — displayed with one. */
  path: string;
  value?: unknown;
  /** Why this operation is required. Shown inline in the diff gate. */
  rationale: string;
}

export interface RepairProposal {
  summary: string;
  operations: PatchOp[];
  /** True when the payload already conformed and the patch is a no-op. */
  no_op: boolean;
  iteration: number;
}

export interface SandboxResult {
  sandbox_id: string;
  provider: string;
  slug: string;
  exit_code: number;
  stdout: string;
  stderr: string;
  duration_ms: number;
  timeout_seconds: number;
  idempotency_key: string;
  destroyed: boolean;
  mode: RunMode;
}

export interface Approval {
  approved: boolean;
  actor: string;
  at: string;
  note: string;
}

export interface Proof {
  algorithm: "SHA-256";
  proof_hash: string;
  canonical_json: string;
  created_at: string;
  prev_hash: string | null;
  /** Whether the client independently re-derived the digest. */
  verification: ProofVerification;
}

export type ProofVerificationStatus =
  | "pending"
  | "verified"
  | "mismatch"
  | "unavailable";

export interface ProofVerification {
  status: ProofVerificationStatus;
  recomputed: string | null;
  checked_at: string | null;
  note: string | null;
}

/** Exactly what gets canonicalised and hashed. Order-independent by design. */
export interface ProofSubject {
  run_id: string;
  created_at: string;
  scenario: string;
  source: RunSource;
  mode: RunMode;
  schema_id: string;
  input_payload: unknown;
  diagnosis: Diagnosis | null;
  proposed_patch: RepairProposal | null;
  verification: {
    provider: string;
    sandbox_id: string;
    exit_code: number;
    duration_ms: number;
    timeout_seconds: number;
    stdout: string;
    stderr: string;
  } | null;
  approval: Approval | null;
  prev_hash: string | null;
  algorithm: "SHA-256";
}

export interface Run {
  id: string;
  created_at: string;
  scenario: string;
  scenario_label: string;
  source: RunSource;
  status: RunStatus;
  mode: RunMode;
  schema_id: string;
  payload: unknown;
  stages: StageRecord[];
  log: LogLine[];
  diagnosis: Diagnosis | null;
  proposal: RepairProposal | null;
  sandbox: SandboxResult | null;
  approval: Approval | null;
  proof: Proof | null;
  retries: number;
  error: string | null;
  connector_id: ConnectorId;
}

/* ------------------------------------------------------------------ */
/* Schema                                                              */
/* ------------------------------------------------------------------ */

export type FieldType = "string" | "number" | "boolean" | "object";

export interface SchemaField {
  path: string;
  type: FieldType;
  required: boolean;
  description: string;
  /** "minor_units" means the value is an integer count of cents. */
  unit?: "minor_units";
  /** "iso4217" means a lowercase three-letter currency code. */
  format?: "iso4217" | "iso8601";
  /** Alternative paths this field may arrive under (legacy/renamed keys). */
  aliases?: string[];
  /** Used when a required field is absent and must be backfilled. */
  default_value?: unknown;
}

export interface ExpectedSchema {
  id: string;
  label: string;
  connector_id: ConnectorId;
  fields: SchemaField[];
  /** When set, a JSON envelope must be unwrapped before field validation. */
  unwrap?: { path: string; remove_after: boolean };
}

/* ------------------------------------------------------------------ */
/* Scenarios, connectors, integrations                                 */
/* ------------------------------------------------------------------ */

export interface Scenario {
  id: string;
  label: string;
  short: string;
  description: string;
  schema_id: string;
  connector_id: ConnectorId;
  payload: unknown;
}

export type ConnectorId =
  | "webhook"
  | "stripe"
  | "sandcovery"
  | "gemini"
  | "supabase"
  | "wellknown"
  | "mcp";

export type IntegrationStatus =
  | "LIVE"
  | "SIMULATION"
  | "LOCAL"
  | "NOT_SET"
  | "NOT_CONFIGURED"
  | "PHASE_2";

export interface Connector {
  id: ConnectorId;
  label: string;
  category: string;
  /** Secret Manager key name, or null when the integration needs no secret. */
  secret_name: string | null;
  detail: string;
  /** Only reachable from an edge function — never from the browser. */
  server_only: boolean;
}

export interface IntegrationState {
  connector_id: ConnectorId;
  status: IntegrationStatus;
  mode: RunMode;
  note: string;
}

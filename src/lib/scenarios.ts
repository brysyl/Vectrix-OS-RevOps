import type { Connector, ExpectedSchema, Scenario } from "./types";

/* ------------------------------------------------------------------ */
/* Expected schemas — the contracts payloads are validated against.    */
/* ------------------------------------------------------------------ */

export const SCHEMA_STRIPE_CHARGE: ExpectedSchema = {
  id: "stripe.charge.settled.v2024-06-20",
  label: "Stripe charge · settled",
  connector_id: "stripe",
  fields: [
    { path: "id", type: "string", required: true, description: "Event id" },
    {
      path: "type",
      type: "string",
      required: true,
      description: "Event type discriminator",
    },
    {
      path: "api_version",
      type: "string",
      required: true,
      description: "API version the event was produced with",
    },
    {
      path: "data.object.id",
      type: "string",
      required: true,
      description: "Charge id",
    },
    {
      path: "data.object.amount",
      type: "number",
      required: true,
      unit: "minor_units",
      description:
        "Captured amount as an integer count of the currency's minor unit",
    },
    {
      path: "data.object.currency",
      type: "string",
      required: true,
      format: "iso4217",
      description: "Lowercase ISO-4217 currency code",
    },
    {
      path: "data.object.captured",
      type: "boolean",
      required: true,
      description: "Whether funds were captured",
      default_value: true,
    },
    {
      path: "data.object.customer",
      type: "string",
      required: true,
      description: "Customer id",
    },
    {
      path: "data.object.metadata.order_ref",
      type: "string",
      required: true,
      description: "Internal order reference",
      aliases: ["data.object.metadata.order_reference"],
      default_value: "ORD-UNKNOWN",
    },
  ],
};

export const SCHEMA_SETTLEMENT: ExpectedSchema = {
  id: "settlement.completed.v1",
  label: "Settlement completed",
  connector_id: "webhook",
  unwrap: { path: "payload", remove_after: true },
  fields: [
    {
      path: "event_type",
      type: "string",
      required: true,
      description: "Event type discriminator",
    },
    {
      path: "txn",
      type: "string",
      required: true,
      description: "Settlement transaction id",
      aliases: ["txn"],
    },
    {
      path: "gross_amount",
      type: "number",
      required: true,
      unit: "minor_units",
      description: "Gross settled amount in minor units",
      aliases: ["gross_amount"],
    },
    {
      path: "currency",
      type: "string",
      required: true,
      format: "iso4217",
      description: "Lowercase ISO-4217 currency code",
      aliases: ["curr"],
    },
    {
      path: "settled_at",
      type: "string",
      required: true,
      format: "iso8601",
      description: "ISO-8601 settlement timestamp",
      aliases: ["settled_at"],
    },
  ],
};

export const SCHEMAS: Record<string, ExpectedSchema> = {
  [SCHEMA_STRIPE_CHARGE.id]: SCHEMA_STRIPE_CHARGE,
  [SCHEMA_SETTLEMENT.id]: SCHEMA_SETTLEMENT,
};

export function getSchema(id: string): ExpectedSchema {
  return SCHEMAS[id] ?? SCHEMA_STRIPE_CHARGE;
}

/* ------------------------------------------------------------------ */
/* Built-in scenarios                                                  */
/* ------------------------------------------------------------------ */

/** Scenario 1 — conforms exactly. Exercises the no-op proof path. */
const CLEAN_CHARGE = {
  id: "evt_1Qx9Zr2eZvKYlo2C8pQ4",
  type: "charge.succeeded",
  created: 1733411111,
  api_version: "2024-06-20",
  data: {
    object: {
      id: "ch_3Pq8Lm2eZvKYlo2C0aBc",
      object: "charge",
      amount: 4250,
      currency: "usd",
      captured: true,
      customer: "cus_Pq12XyZ9AbCdEfGh",
      metadata: { order_ref: "ORD-88213" },
      payment_method_details: { card: { brand: "visa", last4: "4242" } },
    },
  },
};

/**
 * Scenario 2 — the same event after an upstream deploy silently changed the
 * serialiser. Four independent drifts, one of them a key rename.
 */
const MUTATED_CHARGE = {
  id: "evt_1Qx9Zr2eZvKYlo2C8pQ4",
  type: "charge.succeeded",
  created: 1733411111,
  api_version: "2024-06-20",
  data: {
    object: {
      id: "ch_3Pq8Lm2eZvKYlo2C0aBc",
      object: "charge",
      amount: "42.50",
      currency: "USD",
      customer: "cus_Pq12XyZ9AbCdEfGh",
      metadata: { order_reference: "ORD-88213" },
      payment_method_details: { card: { brand: "visa", last4: "4242" } },
    },
  },
};

/**
 * Scenario 4 — a one-liner an integrator curl'd straight in. The envelope
 * carries a double-encoded JSON string and non-canonical field names, so the
 * adapter has to unwrap before it can even see the fields.
 */
const RAW_ENVELOPE = {
  event_type: "settlement.completed",
  delivered_at: "2024-12-05T10:31:04Z",
  payload:
    '{"txn":"tx_77","gross_amount":"1299","curr":"USD","settled_at":"2024-12-05T10:31:02Z"}',
};

export const SCENARIOS: Scenario[] = [
  {
    id: "SCENARIO_1",
    label: "Scenario 1 · Clean Stripe Charge",
    short: "Clean charge",
    description:
      "A well-formed charge.succeeded event. Nothing drifts, the patch is a no-op, and the ledger records a no-op verification.",
    schema_id: SCHEMA_STRIPE_CHARGE.id,
    connector_id: "stripe",
    payload: CLEAN_CHARGE,
  },
  {
    id: "SCENARIO_2",
    label: "Scenario 2 · Mutated Stripe Event",
    short: "Mutated charge",
    description:
      "An upstream deploy changed the serialiser: amount arrived as a decimal string, currency uppercased, captured dropped, and order_ref renamed. Four drifts, one patch.",
    schema_id: SCHEMA_STRIPE_CHARGE.id,
    connector_id: "stripe",
    payload: MUTATED_CHARGE,
  },
  {
    id: "SCENARIO_4",
    label: "Scenario 4 · Raw One-liner Ingest",
    short: "Raw envelope",
    description:
      "A double-encoded JSON envelope POSTed straight at the webhook with non-canonical keys. The orchestrator unwraps and remaps it.",
    schema_id: SCHEMA_SETTLEMENT.id,
    connector_id: "webhook",
    payload: RAW_ENVELOPE,
  },
];

export function getScenario(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

/* ------------------------------------------------------------------ */
/* Integration registry                                                */
/* ------------------------------------------------------------------ */

export const CONNECTORS: Connector[] = [
  {
    id: "webhook",
    label: "Ingest webhook",
    category: "Ingress",
    secret_name: null,
    detail: "Receives raw payloads from any source and opens a run.",
    server_only: true,
  },
  {
    id: "stripe",
    label: "Stripe events",
    category: "Source",
    secret_name: null,
    detail: "Illustrative source contract for charge.succeeded events.",
    server_only: false,
  },
  {
    id: "gemini",
    label: "Gemini reasoning",
    category: "Reasoning",
    secret_name: "GEMINI_API_KEY",
    detail:
      "Diagnoses drift and proposes the repair patch. Called only from the orchestrate edge function.",
    server_only: true,
  },
  {
    id: "sandcovery",
    label: "Sandcovery sandbox",
    category: "Execution",
    secret_name: "SANDCOVERY_API_KEY",
    detail:
      "Creates an ephemeral microVM, applies the patch, and runs verification. Bearer auth, server only.",
    server_only: true,
  },
  {
    id: "supabase",
    label: "Proof ledger",
    category: "Storage",
    secret_name: "SUPABASE_SERVICE_ROLE_KEY",
    detail:
      "Canonicalises the run and persists the SHA-256 proof. Service role key stays server side.",
    server_only: true,
  },
  {
    id: "wellknown",
    label: "Wellknown registry",
    category: "Discovery",
    secret_name: "WELLKNOWN_API_KEY",
    detail:
      "Tool discovery and hot-binding. Not configured — the vendor documentation is required before any endpoint can be implemented.",
    server_only: true,
  },
  {
    id: "mcp",
    label: "MCP gateway",
    category: "Governance",
    secret_name: null,
    detail:
      "JSON-RPC manifest exposing the four governance tools. Deferred to phase 2.",
    server_only: true,
  },
];

/** Which connectors each stage depends on — drives the live edge highlighting. */
export const STAGE_DEPENDENCIES: Record<string, string[]> = {
  INGEST: ["webhook"],
  REASON: ["gemini"],
  CONNECT: ["sandcovery"],
  ACT: ["sandcovery"],
};

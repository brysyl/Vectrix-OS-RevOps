import type {
  Diagnosis,
  ExpectedSchema,
  PatchOp,
  RepairProposal,
  SchemaField,
  ViolationCode,
} from "./types";

/**
 * Deterministic drift analysis.
 *
 * This is the required fallback engine: it produces exactly the same typed
 * shape as the Gemini response, so the four-stage loop completes with no API
 * keys present. The `orchestrate` edge function ports this logic verbatim so
 * behaviour is identical in LIVE and SIMULATION modes.
 */

export interface Violation {
  code: ViolationCode;
  path: string;
  message: string;
}

export interface Analysis {
  violations: Violation[];
  diagnosis: Diagnosis;
  proposal: RepairProposal;
  /** The payload after the proposed patch is applied. */
  normalized: unknown;
}

/* ------------------------------------------------------------------ */
/* Path helpers — dotted paths, no leading "$"                          */
/* ------------------------------------------------------------------ */

export function readPath(source: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc !== null && typeof acc === "object" && !Array.isArray(acc)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, source);
}

function deepClone<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

export function writePath(source: unknown, path: string, value: unknown): unknown {
  const root = deepClone(source) as Record<string, unknown>;
  const keys = path.split(".");
  let cursor = root;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const key = keys[i];
    const next = cursor[key];
    if (next === null || typeof next !== "object" || Array.isArray(next)) {
      cursor[key] = {};
    }
    cursor = cursor[key] as Record<string, unknown>;
  }
  cursor[keys[keys.length - 1]] = value;
  return root;
}

export function removePath(source: unknown, path: string): unknown {
  const root = deepClone(source) as Record<string, unknown>;
  const keys = path.split(".");
  let cursor: Record<string, unknown> | undefined = root;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const next = cursor?.[keys[i]];
    if (next === null || typeof next !== "object" || Array.isArray(next)) {
      return root;
    }
    cursor = next as Record<string, unknown>;
  }
  if (cursor) delete cursor[keys[keys.length - 1]];
  return root;
}

export function applyOperations(payload: unknown, ops: PatchOp[]): unknown {
  return ops.reduce<unknown>((acc, op) => {
    if (op.op === "remove") return removePath(acc, op.path);
    return writePath(acc, op.path, op.value);
  }, payload);
}

export function displayPath(path: string): string {
  return `$.${path}`;
}

function tryParseObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Coercion                                                            */
/* ------------------------------------------------------------------ */

interface Coercion {
  value: unknown;
  changed: boolean;
  code: ViolationCode;
  rationale: string;
}

function coerceValue(value: unknown, field: SchemaField): Coercion {
  const noChange: Coercion = {
    value,
    changed: false,
    code: "FIELD_TYPE_DRIFT",
    rationale: "",
  };

  // Minor units arriving as a string. A decimal point means the upstream
  // serialiser switched to major units, so scale up to minor units.
  if (field.unit === "minor_units" && typeof value === "string") {
    const trimmed = value.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const decimal = trimmed.includes(".");
      const numeric = Math.round(Number(trimmed) * (decimal ? 100 : 1));
      return {
        value: numeric,
        changed: true,
        code: "COERCIBLE_STRING",
        rationale: decimal
          ? `Amount arrived as the decimal string ${JSON.stringify(value)} in major units. Scale to ${numeric} minor units so downstream arithmetic stays integer-only.`
          : `Amount arrived as the string ${JSON.stringify(value)}. Coerce to the integer ${numeric} to satisfy the integer minor-units contract.`,
      };
    }
  }

  // Currency casing.
  if (
    field.format === "iso4217" &&
    typeof value === "string" &&
    value !== value.toLowerCase()
  ) {
    return {
      value: value.toLowerCase(),
      changed: true,
      code: "ENUM_CASE_DRIFT",
      rationale: `Currency code arrived as ${JSON.stringify(value)}. Lowercase to the ISO-4217 form ${JSON.stringify(value.toLowerCase())}.`,
    };
  }

  // Straight type mismatches.
  if (typeof value !== field.type) {
    if (field.type === "number" && typeof value === "string") {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) {
        return {
          value: numeric,
          changed: true,
          code: "FIELD_TYPE_DRIFT",
          rationale: `Field is declared ${field.type} but arrived as a ${typeof value}. Coerce ${JSON.stringify(value)} to ${numeric}.`,
        };
      }
    }
    if (field.type === "boolean" && (value === "true" || value === "false")) {
      return {
        value: value === "true",
        changed: true,
        code: "FIELD_TYPE_DRIFT",
        rationale: `Field is declared boolean but arrived as the string ${JSON.stringify(value)}. Parse the literal instead of truthy-checking a string.`,
      };
    }
  }

  return noChange;
}

/* ------------------------------------------------------------------ */
/* Analysis                                                            */
/* ------------------------------------------------------------------ */

export function analyze(
  payload: unknown,
  schema: ExpectedSchema,
  iteration = 0,
): Analysis {
  const violations: Violation[] = [];
  const ops: PatchOp[] = [];
  let working: unknown = payload;

  // ---- Pass 1: unwrap a double-encoded envelope, if the schema declares one.
  if (schema.unwrap) {
    const raw = readPath(payload, schema.unwrap.path);
    if (typeof raw === "string") {
      const decoded = tryParseObject(raw);
      if (decoded) {
        violations.push({
          code: "DOUBLE_ENCODED_PAYLOAD",
          path: schema.unwrap.path,
          message: `Envelope carries a JSON string at ${schema.unwrap.path} rather than structured data.`,
        });

        for (const field of schema.fields) {
          const candidates = [field.path, ...(field.aliases ?? [])];
          const found = candidates.find(
            (candidate) => readPath(decoded, candidate) !== undefined,
          );
          if (!found) continue;
          const coerced = coerceValue(readPath(decoded, found), field);
          if (coerced.changed) {
            violations.push({
              code: coerced.code,
              path: field.path,
              message: `Inside the envelope, ${quoteless(field.path)} ${coerced.rationale}`,
            });
          }
          ops.push({
            op: "add",
            path: field.path,
            value: coerced.value,
            rationale: `Promote ${quoteless(field.path)} out of the ${quoteless(schema.unwrap.path)} envelope onto the root record.`,
          });
          working = writePath(working, field.path, coerced.value);
        }

        if (schema.unwrap.remove_after) {
          ops.push({
            op: "remove",
            path: schema.unwrap.path,
            rationale: `Drop the ${quoteless(schema.unwrap.path)} envelope once its contents are first-class fields.`,
          });
          working = removePath(working, schema.unwrap.path);
        }
      }
    }
  }

  // ---- Pass 2: validate every declared field against the working document.
  for (const field of schema.fields) {
    const present = readPath(working, field.path);

    if (present === undefined) {
      const alias = (field.aliases ?? []).find(
        (candidate) => readPath(working, candidate) !== undefined,
      );

      if (alias) {
        const coerced = coerceValue(readPath(working, alias), field);
        ops.push({
          op: "add",
          path: field.path,
          value: coerced.value,
          rationale: `Restore the canonical key. Upstream renamed ${quoteless(alias)} to ${quoteless(field.path)}.`,
        });
        ops.push({
          op: "remove",
          path: alias,
          rationale: `Drop the legacy key ${quoteless(alias)} now the value is mapped.`,
        });
        working = removePath(
          writePath(working, field.path, coerced.value),
          alias,
        );
        violations.push({
          code: "FIELD_RENAMED",
          path: field.path,
          message: `Canonical key ${quoteless(field.path)} is missing; the value arrived under the legacy key ${quoteless(alias)}.`,
        });
        continue;
      }

      if (field.required) {
        const fallback = field.default_value;
        ops.push({
          op: "add",
          path: field.path,
          value: fallback,
          rationale: `Required field is absent upstream. Backfill the declared default (${JSON.stringify(fallback)}).`,
        });
        working = writePath(working, field.path, fallback);
        violations.push({
          code: "MISSING_REQUIRED_FIELD",
          path: field.path,
          message: `Required field ${quoteless(field.path)} is absent from the payload.`,
        });
      }
      continue;
    }

    const coerced = coerceValue(present, field);
    if (coerced.changed) {
      ops.push({
        op: "replace",
        path: field.path,
        value: coerced.value,
        rationale: coerced.rationale,
      });
      working = writePath(working, field.path, coerced.value);
      violations.push({
        code: coerced.code,
        path: field.path,
        message: coerced.rationale,
      });
    }
  }

  // ---- Retry iterations harden the patch so a re-run is not a no-op copy.
  if (iteration > 0 && ops.length > 0) {
    ops.push({
      op: "add",
      path: "_vectrix.reconciled",
      value: { iteration, strategy: "strict-coercion" },
      rationale: `Stamp the reconciled record (attempt ${iteration}) so downstream consumers can tell a normalised payload from a raw one.`,
    });
    working = writePath(working, "_vectrix.reconciled", {
      iteration,
      strategy: "strict-coercion",
    });
  }

  const normalized = applyOperations(payload, ops);

  return {
    violations,
    diagnosis: buildDiagnosis(violations, schema),
    proposal: {
      summary:
        ops.length === 0
          ? `No drift detected — the source already emits the canonical ${schema.label} shape. The patch is a no-op.`
          : `Normalise ${violations.length} drift${violations.length === 1 ? "" : "s"} across ${ops.length} operation${ops.length === 1 ? "" : "s"} to satisfy ${schema.id}.`,
      operations: ops,
      no_op: ops.length === 0,
      iteration,
    },
    normalized,
  };
}

function quoteless(path: string): string {
  return path;
}

function buildDiagnosis(
  violations: Violation[],
  schema: ExpectedSchema,
): Diagnosis {
  if (violations.length === 0) {
    return {
      violation_type: "NONE",
      drift_path: null,
      root_cause: `The payload conforms to ${schema.label} (${schema.id}). Every required field is present and correctly typed, so no repair is required.`,
      confidence: 0.99,
      evidence: [
        `All ${schema.fields.length} declared fields resolved.`,
        "No type, casing or key-name drift detected.",
        "Patch produced zero operations.",
      ],
      engine: "rules",
      degraded_reason: null,
    };
  }

  const primary = violations[0];
  const others = violations.length - 1;

  return {
    violation_type: primary.code,
    drift_path: primary.path,
    root_cause: `${schema.label} no longer conforms. Primary fault at ${displayPath(primary.path)}: ${primary.message}${
      others > 0
        ? ` ${others} further drift${others === 1 ? "" : "s"} detected in the same payload.`
        : ""
    }`,
    confidence: Math.max(0.72, 0.96 - 0.03 * others),
    evidence: [
      `Validated against ${schema.id}.`,
      ...violations.map((v) => `${displayPath(v.path)} — ${v.message}`),
    ],
    engine: "rules",
    degraded_reason: null,
  };
}

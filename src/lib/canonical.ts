import type { ProofVerification, ProofVerificationStatus } from "./types";

/**
 * Canonical JSON — lexicographically sorted keys, no insignificant whitespace.
 *
 * This is the single implementation of canonicalisation in the client. The
 * `audit-proof` edge function must mirror it exactly: if the two ever diverge,
 * the independent re-derivation silently fails and a valid proof looks forged.
 */
export function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      out[key] = sortKeysDeep(source[key]);
    }
    return out;
  }
  return value;
}

export function canonicalJson(value: unknown): string {
  const sorted = sortKeysDeep(value);
  // JSON.stringify omits undefined properties, which is what we want: an
  // absent optional field must not change the digest.
  return JSON.stringify(sorted);
}

/** Byte-stable pretty print, used for the proof download and the diff. */
export function prettyJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export function isSubtleAvailable(): boolean {
  return (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.subtle !== "undefined" &&
    typeof globalThis.crypto.subtle.digest === "function" &&
    typeof TextEncoder !== "undefined"
  );
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

/**
 * SHA-256 over a UTF-8 string. Returns null when Web Crypto is unavailable
 * (non-secure context) so callers degrade to "unavailable" rather than crash.
 */
export async function sha256Hex(input: string): Promise<string | null> {
  if (!isSubtleAvailable()) return null;
  try {
    const digest = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(input),
    );
    return toHex(digest);
  } catch {
    return null;
  }
}

/**
 * Independently re-derive the digest from the canonical JSON the server
 * returned, and only report "verified" on an exact match.
 */
export async function verifyCanonical(
  canonical: string,
  expectedHash: string,
): Promise<ProofVerification> {
  const status: ProofVerificationStatus = "verified";
  if (!isSubtleAvailable()) {
    return {
      status: "unavailable",
      recomputed: null,
      checked_at: new Date().toISOString(),
      note: "Web Crypto is unavailable in this context, so the digest could not be independently re-derived.",
    };
  }
  const recomputed = await sha256Hex(canonical);
  if (!recomputed) {
    return {
      status: "unavailable",
      recomputed: null,
      checked_at: new Date().toISOString(),
      note: "SHA-256 re-derivation failed.",
    };
  }
  if (recomputed === expectedHash) {
    return {
      status,
      recomputed,
      checked_at: new Date().toISOString(),
      note: null,
    };
  }
  return {
    status: "mismatch",
    recomputed,
    checked_at: new Date().toISOString(),
    note: "The digest re-derived in the browser does not match the hash the ledger issued. Treat this proof as untrusted.",
  };
}

/** Short display form of a hash, e.g. "a3f1c9…4e02". */
export function shortHash(hash: string, head = 10, tail = 6): string {
  if (hash.length <= head + tail + 1) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

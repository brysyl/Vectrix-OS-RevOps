import { Ban, Download, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import { prettyJson } from "../lib/canonical";
import type { Run } from "../lib/types";
import { downloadFile } from "../lib/util";
import { CopyButton } from "./CopyButton";
import { Panel } from "./ui";

function StatusBanner({ run }: { run: Run }) {
  if (run.status === "REJECTED") {
    return (
      <div className="flex flex-col gap-1 px-3 py-3">
        <span className="inline-flex items-center gap-2 font-heading text-[11px] font-semibold tracking-[0.14em] text-muted-strong uppercase">
          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
          No proof was issued
        </span>
        <p className="text-[11px] leading-relaxed text-muted">
          The run was rejected at the human gate, so nothing was written to{" "}
          <code className="font-mono text-muted-strong">audit_proofs</code>. This is
          the point of the gate: a rejection leaves no seal to defend.
        </p>
      </div>
    );
  }
  if (run.status === "FAILED") {
    return (
      <div className="flex flex-col gap-1 px-3 py-3">
        <span className="inline-flex items-center gap-2 font-heading text-[11px] font-semibold tracking-[0.14em] text-sim uppercase">
          <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
          Run failed · not sealed
        </span>
        <p className="text-[11px] leading-relaxed text-muted">
          No clean exit code was ever captured, so the run cannot be proven and no
          proof was issued. {run.error}
        </p>
      </div>
    );
  }
  if (run.status === "AWAITING_APPROVAL") {
    return (
      <div className="flex flex-col gap-1 px-3 py-3">
        <span className="inline-flex items-center gap-2 font-heading text-[11px] font-semibold tracking-[0.14em] text-muted-strong uppercase">
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          Not sealed yet
        </span>
        <p className="text-[11px] leading-relaxed text-muted">
          A proof is issued only after you approve. The pipeline is holding at the
          gate and the digest does not exist yet.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1 px-3 py-3">
      <span className="font-heading text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">
        Awaiting a sealed run
      </span>
      <p className="text-[11px] leading-relaxed text-muted">
        Run a scenario to completion and approve it, and the SHA-256 proof appears
        here with its independent re-derivation.
      </p>
    </div>
  );
}

export function ProofPanel({ run }: { run: Run }) {
  const proof = run.proof;

  if (!proof) {
    return (
      <Panel title="Proof">
        <StatusBanner run={run} />
      </Panel>
    );
  }

  const verification = proof.verification;
  const verified = verification.status === "verified";

  return (
    <Panel
      title="Proof"
      action={
        <span
          className={
            verified
              ? "inline-flex items-center gap-1.5 rounded border border-add/45 bg-add/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-add"
              : "inline-flex items-center gap-1.5 rounded border border-sim/40 bg-sim/12 px-1.5 py-0.5 font-mono text-[10px] tracking-wide text-sim"
          }
        >
          {verified ? (
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          ) : (
            <TriangleAlert className="h-3 w-3" aria-hidden="true" />
          )}
          {verification.status === "verified"
            ? "PROOF VERIFIED"
            : verification.status === "mismatch"
              ? "DIGEST MISMATCH"
              : "UNVERIFIED"}
        </span>
      }
    >
      <div className="flex flex-col gap-2 p-2.5">
        <dl className="flex flex-col gap-1.5 rounded border border-border bg-white/[0.02] p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <dt className="font-heading text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              SHA-256
            </dt>
            <dd className="min-w-0 flex-1">
              <span className="block max-w-full break-all font-mono text-[11px] text-foreground">
                {proof.proof_hash || "—"}
              </span>
            </dd>
            <CopyButton value={proof.proof_hash} label="Copy the proof hash" />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <dt className="font-heading text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Prev hash
            </dt>
            <dd className="min-w-0 flex-1">
              <span className="block break-all font-mono text-[10.5px] text-muted">
                {proof.prev_hash ?? "genesis (first proof in this chain)"}
              </span>
            </dd>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-muted">
            <span>algorithm={proof.algorithm}</span>
            <span>issued={proof.created_at}</span>
            <span>
              recomputed_in_browser={verification.recomputed ? "match" : "n/a"}
            </span>
          </div>
        </dl>

        <p className="text-[11px] leading-relaxed text-muted">
          {verified ? (
            <>
              The digest above was re-derived independently in your browser with{" "}
              <code className="font-mono text-muted-strong">
                crypto.subtle.digest
              </code>{" "}
              over the canonical JSON the ledger returned, and the two matched
              exactly. The record binds the input payload, the proposed patch, the
              captured sandbox output, and your approval into one digest.
            </>
          ) : verification.status === "mismatch" ? (
            <>
              The browser's re-derivation does <strong>not</strong> match the issued
              hash. Treat this proof as untrusted.
            </>
          ) : (
            verification.note
          )}
        </p>

        {verification.recomputed ? (
          <div className="flex flex-wrap items-center gap-2 rounded border border-border bg-white/[0.02] px-2.5 py-1.5">
            <span className="font-heading text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Locally derived
            </span>
            <span className="min-w-0 flex-1 break-all font-mono text-[10.5px] text-accent">
              {verification.recomputed}
            </span>
          </div>
        ) : null}

        <div className="flex flex-col overflow-hidden rounded border border-border">
          <div className="flex items-center justify-between gap-2 border-b border-border px-2.5 py-1.5">
            <span className="font-heading text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Canonical JSON · the exact bytes that were hashed
            </span>
            <span className="flex items-center gap-2">
              <CopyButton
                value={proof.canonical_json}
                label="Copy the canonical JSON"
              />
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `${run.id}-proof.json`,
                    prettyJson({
                      run_id: run.id,
                      algorithm: proof.algorithm,
                      proof_hash: proof.proof_hash,
                      prev_hash: proof.prev_hash,
                      created_at: proof.created_at,
                      canonical_json: proof.canonical_json,
                    }),
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-border-strong bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-muted-strong transition-colors duration-150 hover:border-accent/50 hover:text-accent active:scale-[0.97]"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                DOWNLOAD
              </button>
            </span>
          </div>
          <pre className="max-h-64 overflow-auto px-2.5 py-2 font-mono text-[10px] leading-relaxed break-all whitespace-pre-wrap text-muted-strong">
            {proof.canonical_json}
          </pre>
        </div>
      </div>
    </Panel>
  );
}

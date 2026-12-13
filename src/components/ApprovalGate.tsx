import { useState } from "react";
import {
  Ban,
  CircleCheck,
  CircleDot,
  IdCard,
  ShieldCheck,
} from "lucide-react";
import { applyOperations, displayPath } from "../lib/engine";
import type { Run } from "../lib/types";
import { cx, formatDuration } from "../lib/util";
import { JsonDiff } from "./JsonDiff";

export function ApprovalGate({
  run,
  onApprove,
  onReject,
  busy,
}: {
  run: Run;
  onApprove: (note: string) => void;
  onReject: (note: string) => void;
  busy: boolean;
}) {
  const [note, setNote] = useState("");
  const pending = run.status === "AWAITING_APPROVAL";
  const decided = run.approval !== null;

  if (!run.proposal && !decided) return null;

  const driftPaths = run.diagnosis?.drift_path ? [run.diagnosis.drift_path] : [];
  const after = run.proposal
    ? applyOperations(run.payload, run.proposal.operations)
    : run.payload;

  return (
    <section className="flex flex-col rounded-[10px] border border-accent/35 bg-accent/[0.04]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-accent/25 px-3 py-2">
        <span className="flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <h3 className="font-heading text-[10px] font-semibold tracking-[0.16em] text-accent uppercase">
            Human approval gate
          </h3>
        </span>
        {pending ? (
          <span className="inline-flex items-center gap-1.5 rounded border border-accent/40 bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent">
            <CircleDot className="h-3 w-3 animate-live-pulse" aria-hidden="true" />
            PAUSED · AWAITING DECISION
          </span>
        ) : decided ? (
          <span
            className={cx(
              "inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 font-mono text-[10px]",
              run.approval?.approved
                ? "border-add/40 bg-add/10 text-add"
                : "border-border-strong bg-white/5 text-muted-strong",
            )}
          >
            {run.approval?.approved ? (
              <CircleCheck className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Ban className="h-3 w-3" aria-hidden="true" />
            )}
            {run.approval?.approved ? "APPROVED" : "REJECTED"} ·{" "}
            {run.approval?.actor}
          </span>
        ) : null}
      </header>

      {pending ? (
        <p className="border-b border-accent/20 bg-accent/[0.04] px-3 py-2 text-[11px] leading-relaxed text-muted-strong">
          The patch was executed and verified in the sandbox, but{" "}
          <span className="text-accent">nothing has been applied</span> and no proof
          exists yet. Approving writes an approval record that is included in the
          SHA-256 digest; rejecting ends the run with no proof row at all.
        </p>
      ) : null}

      <div className="flex flex-col gap-2 p-2.5">
        <p className="text-[11px] leading-relaxed text-foreground">
          {run.proposal?.summary ??
            "No operations were recorded for this run."}
        </p>

        {run.proposal && run.proposal.operations.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {run.proposal.operations.map((op, index) => (
              <li
                key={`${op.path}-${index}`}
                className="flex items-start gap-2 rounded border border-border bg-white/[0.03] px-2 py-1.5"
              >
                <span className="shrink-0 rounded border border-border-strong px-1 font-mono text-[9px] tracking-wider text-muted-strong uppercase">
                  {op.op}
                </span>
                <span className="min-w-0 flex flex-col gap-0.5">
                  <span className="truncate font-mono text-[10.5px] text-accent">
                    {displayPath(op.path)}
                  </span>
                  <span className="text-[10.5px] leading-snug text-muted">
                    {op.rationale}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="overflow-hidden rounded border border-border">
          <JsonDiff before={run.payload} after={after} driftPaths={driftPaths} />
        </div>

        {run.sandbox ? (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 rounded border border-border bg-white/[0.02] px-2.5 py-2 font-mono text-[10px] sm:grid-cols-4">
            {[
              ["provider", run.sandbox.provider],
              ["sandbox", run.sandbox.sandbox_id],
              ["slug", run.sandbox.slug],
              ["exit_code", String(run.sandbox.exit_code)],
              ["duration", formatDuration(run.sandbox.duration_ms)],
              ["timeout_s", String(run.sandbox.timeout_seconds)],
              ["idempotency", run.sandbox.idempotency_key],
              ["destroyed", run.sandbox.destroyed ? "true" : "false"],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col">
                <dt className="text-muted">{label}</dt>
                <dd className="truncate text-muted-strong" title={value}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}

        {pending ? (
          <div className="flex flex-col gap-2 border-t border-accent/25 pt-2.5">
            <label htmlFor="gate-note" className="sr-only">
              Decision note
            </label>
            <input
              id="gate-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              aria-describedby="gate-note-hint"
              placeholder="Optional note — recorded in the approval row and in the digest"
              className="w-full rounded-md border border-border-strong bg-background/70 px-2.5 py-1.5 text-[11px] text-foreground outline-none transition-colors duration-150 placeholder:text-muted focus:border-accent/60"
            />
            {/*
             * The placeholder carries the explanation for sighted users but is
             * never announced and disappears on typing, so it is mirrored as a
             * description: optional, and it feeds the proof digest.
             */}
            <span id="gate-note-hint" className="sr-only">
              Optional. The note is recorded in the approval row and included in the
              SHA-256 proof digest.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onApprove(note)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-accent/50 bg-accent/15 px-3 py-2 text-[11px] font-semibold tracking-wide text-accent uppercase transition-colors duration-150 hover:bg-accent/25 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Approve &amp; apply
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onReject(note)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border-strong bg-white/[0.04] px-3 py-2 text-[11px] font-semibold tracking-wide text-muted-strong uppercase transition-colors duration-150 hover:border-sim/50 hover:bg-sim/10 hover:text-sim active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Reject
              </button>
              <span className="text-[10.5px] text-muted">
                Keyboard: Tab to either button, Enter to activate. Escape does not
                dismiss a decision.
              </span>
            </div>
          </div>
        ) : decided ? (
          <div className="flex flex-col gap-1 border-t border-border pt-2.5">
            <span className="font-heading text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Decision record
            </span>
            <p className="text-[11px] text-muted-strong">
              {run.approval?.approved ? "Approved" : "Rejected"} by{" "}
              <span className="font-mono text-foreground">{run.approval?.actor}</span>{" "}
              at{" "}
              <span className="font-mono text-foreground">
                {new Date(run.approval?.at ?? "").toLocaleString()}
              </span>
            </p>
            <p className="flex items-start gap-1.5 text-[11px] text-muted">
              <IdCard className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              {run.approval?.note}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

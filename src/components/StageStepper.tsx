import { useEffect, useState } from "react";
import { CircleCheck, CircleDot, LoaderCircle, TriangleAlert } from "lucide-react";
import type { RunStatus, StageId, StageRecord, StageState } from "../lib/types";
import { cx, formatClock, formatDuration } from "../lib/util";

const STAGE_BLURB: Record<StageId, string> = {
  INGEST: "Payload accepted and a run opened",
  REASON: "Drift diagnosed and a repair proposed",
  CONNECT: "Capability resolved, scoped token minted",
  ACT: "Patch executed and verified in a sandbox",
};

/** Present-tense phrasing, because this is spoken while the stage is running. */
const STAGE_PROGRESS: Record<StageId, string> = {
  INGEST: "normalising the incoming payload",
  REASON: "diagnosing the drift and drafting a repair",
  CONNECT: "resolving the capability and minting a scoped token",
  ACT: "executing the patch in a sandbox and verifying it",
};

const STATE_STYLE: Record<StageState, string> = {
  idle: "border-border bg-white/[0.02] text-muted",
  active: "border-accent/60 bg-accent/[0.07] text-foreground",
  done: "border-accent/35 bg-accent/[0.05] text-foreground",
  failed: "border-sim/50 bg-sim/[0.08] text-foreground",
};

const ANNOUNCE_DELAY_MS = 80;

/**
 * What the stepper says out loud. Only two moments are worth interrupting a
 * screen reader user for: the move onto a new stage, and the pause for a human
 * decision. Everything else stays silent on purpose — a sealed run and a failed
 * one are already announced by the toast region, and repeating them here would
 * make the pipeline double-speak.
 *
 * An empty string means "nothing to say", and clearing the region is itself
 * silent, so a finished run drops back to quiet without a word.
 */
function spokenProgress(stages: StageRecord[], status: RunStatus): string {
  if (status === "AWAITING_APPROVAL") {
    return (
      "Pipeline paused, awaiting your approval. Review the human approval gate " +
      "and approve or reject the repair."
    );
  }

  const index = stages.findIndex((stage) => stage.state === "active");
  const stage = index === -1 ? undefined : stages[index];
  if (!stage) return "";

  return `Stage ${index + 1} of ${stages.length}, ${stage.id}: ${STAGE_PROGRESS[stage.id]}.`;
}

/**
 * Holds the spoken text back by a tick. A live region that mounts with its text
 * already in place is regularly not read out at all, so the sentence has to
 * land in the DOM *after* the region does. The cleanup collapses a fast burst
 * of stage changes into a single announcement rather than a queue of them.
 */
function useSpokenProgress(text: string): string {
  const [spoken, setSpoken] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSpoken(text), ANNOUNCE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [text]);
  return spoken;
}

function StateIcon({ state }: { state: StageState }) {
  if (state === "active") {
    return <LoaderCircle className="h-3.5 w-3.5 animate-spin text-accent" aria-hidden="true" />;
  }
  if (state === "done") {
    return <CircleCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />;
  }
  if (state === "failed") {
    return <TriangleAlert className="h-3.5 w-3.5 text-sim" aria-hidden="true" />;
  }
  return <CircleDot className="h-3.5 w-3.5 text-muted" aria-hidden="true" />;
}

function stateLabel(state: StageState): string {
  if (state === "active") return "RUNNING";
  if (state === "done") return "COMPLETE";
  if (state === "failed") return "FAILED";
  return "IDLE";
}

export function StageStepper({
  stages,
  status,
  busy,
}: {
  stages: StageRecord[];
  status: RunStatus;
  busy: boolean;
}) {
  const spoken = useSpokenProgress(spokenProgress(stages, status));

  return (
    <>
      {/*
       * Rendered even when empty so the region already exists in the
       * accessibility tree before the first stage change arrives. It sits
       * outside the aria-busy element on purpose — see the note on the list.
       */}
      <div role="status" aria-atomic="true" className="sr-only">
        {spoken}
      </div>

      {/*
       * Marked busy while a stage is running, which tells assistive tech the
       * cards below are in flux and should not be narrated as they change. The
       * spoken progress above therefore lives *outside* this element: marking
       * an ancestor busy would swallow the very updates it exists to deliver.
       */}
      <ol aria-busy={busy} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {stages.map((stage, index) => (
          <li key={stage.id}>
            <div
              className={cx(
                "flex h-full flex-col gap-1.5 rounded-lg border px-2.5 py-2 transition-colors duration-200",
                STATE_STYLE[stage.state],
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-muted tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="font-heading text-[11px] font-semibold tracking-[0.12em]">
                    {stage.id}
                  </span>
                </span>
                <StateIcon state={stage.state} />
              </div>

              <span
                className={cx(
                  "font-mono text-[10px]",
                  stage.state === "active"
                    ? "text-accent"
                    : stage.state === "failed"
                      ? "text-sim"
                      : "text-muted",
                )}
              >
                {stateLabel(stage.state)}
              </span>

              <p className="text-[10px] leading-snug text-muted">
                {stage.note ?? STAGE_BLURB[stage.id]}
              </p>

              <dl className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-1.5 font-mono text-[10px] tabular-nums">
                <div className="flex items-center gap-1">
                  <dt className="sr-only">{stage.id} start time</dt>
                  <dd className="text-muted">{formatClock(stage.startedAt)}</dd>
                </div>
                <div className="flex items-center gap-1">
                  <dt className="sr-only">{stage.id} duration</dt>
                  <dd
                    className={cx(
                      stage.state === "active" ? "text-accent" : "text-muted-strong",
                    )}
                  >
                    {stage.state === "active"
                      ? "running"
                      : formatDuration(stage.durationMs)}
                  </dd>
                </div>
              </dl>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

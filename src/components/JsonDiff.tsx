import { useMemo } from "react";
import { diffJson } from "../lib/jsonDiff";
import type { DiffKind } from "../lib/jsonDiff";
import { cx } from "../lib/util";

const KIND_ROW: Record<DiffKind, string> = {
  same: "",
  // Red and green appear here and nowhere else in the console.
  add: "bg-add/[0.10] text-add",
  remove: "bg-remove/[0.10] text-remove",
};

const KIND_GUTTER: Record<DiffKind, string> = {
  same: "text-muted/40",
  add: "text-add",
  remove: "text-remove",
};

const KIND_MARK: Record<DiffKind, string> = {
  same: " ",
  add: "+",
  remove: "−",
};

/**
 * The +/− gutter is hidden from assistive tech because a bare "plus" carries no
 * meaning mid-sentence. These prefixes say the same thing in words, so a line
 * reads as "removed: "quota": 1000" instead of a punctuation mark.
 */
const KIND_SR: Record<DiffKind, string> = {
  same: "",
  add: "added: ",
  remove: "removed: ",
};

export function JsonDiff({
  before,
  after,
  driftPaths = [],
}: {
  before: unknown;
  after: unknown;
  driftPaths?: string[];
}) {
  const result = useMemo(
    () => diffJson(before, after, driftPaths),
    [before, after, driftPaths],
  );

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border px-2.5 py-1.5">
        <span className="font-heading text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
          Diff · received → proposed
        </span>
        {/* "+2 −1" is speech-hostile, so the tally is spelled out instead. */}
        <span className="sr-only">
          {result.added} added, {result.removed} removed.
        </span>
        <span
          aria-hidden="true"
          className="flex items-center gap-2 font-mono text-[10px] tabular-nums"
        >
          <span className="text-add">+{result.added}</span>
          <span className="text-remove">−{result.removed}</span>
        </span>
      </div>

      {result.added === 0 && result.removed === 0 ? (
        <p className="px-2.5 py-3 text-[11px] text-muted">
          No operations were proposed — the payload already matches the declared
          contract, so this patch is an explicit no-op. The ledger still records a
          verification and a proof.
        </p>
      ) : (
        <div className="max-h-72 min-h-0 overflow-auto py-1 font-mono text-[10.5px] leading-relaxed">
          <ol>
            {result.lines.map((line, index) => (
              <li
                key={index}
                className={cx(
                  "flex gap-2 px-2.5",
                  KIND_ROW[line.kind],
                  line.drift && "border-l-2 border-accent",
                )}
              >
                {/*
                 * Line numbers are gutter chrome — read aloud they are just a
                 * stutter of digits before the line itself. Hidden, along with
                 * the +/− mark, which KIND_SR then restates in words.
                 */}
                <span
                  aria-hidden="true"
                  className={cx(
                    "w-6 shrink-0 text-right text-muted/50 select-none tabular-nums",
                  )}
                >
                  {line.oldNo ?? ""}
                </span>
                <span
                  aria-hidden="true"
                  className={cx(
                    "w-6 shrink-0 text-right text-muted/50 select-none tabular-nums",
                  )}
                >
                  {line.newNo ?? ""}
                </span>
                <span
                  className={cx("w-3 shrink-0 select-none", KIND_GUTTER[line.kind])}
                  aria-hidden="true"
                >
                  {KIND_MARK[line.kind]}
                </span>
                <span className="sr-only">{KIND_SR[line.kind]}</span>
                <span className="whitespace-pre">{line.text || " "}</span>
                {line.drift ? (
                  <span className="ml-auto shrink-0 font-mono text-[9px] tracking-wider text-accent">
                    DRIFT
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

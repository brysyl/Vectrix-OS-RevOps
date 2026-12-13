import { Trash2, X } from "lucide-react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useVectrix } from "../store/useVectrix";

export function ConfirmDialog() {
  const open = useVectrix((state) => state.clearOpen);
  const setClearOpen = useVectrix((state) => state.setClearOpen);
  const clearLedger = useVectrix((state) => state.clearLedger);
  const runs = useVectrix((state) => state.runs);
  const ref = useFocusTrap<HTMLDivElement>(open, () => setClearOpen(false));

  if (!open) return null;

  const proofs = runs.filter((run) => run.proof !== null).length;

  return (
    <>
      <div
        className="animate-backdrop-in fixed inset-0 z-40 bg-black/65 backdrop-blur-sm"
        onClick={() => setClearOpen(false)}
        aria-hidden="true"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-ledger-title"
        tabIndex={-1}
        className="animate-dialog-in fixed top-1/2 left-1/2 z-50 flex w-[min(420px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-[10px] border border-border-strong bg-surface p-4 outline-none shadow-2xl"
      >
        <span className="flex items-start justify-between gap-3">
          <span className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md border border-sim/40 bg-sim/10 text-sim">
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h2
              id="clear-ledger-title"
              className="font-heading text-sm font-semibold text-foreground"
            >
              Clear the ledger?
            </h2>
          </span>
          <button
            type="button"
            onClick={() => setClearOpen(false)}
            aria-label="Cancel clearing the ledger"
            className="cursor-pointer rounded p-1 text-muted transition-colors duration-150 hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </span>

        <p className="text-[12px] leading-relaxed text-muted">
          This deletes{" "}
          <span className="text-foreground">
            {runs.length} run{runs.length === 1 ? "" : "s"}
          </span>{" "}
          and{" "}
          <span className="text-foreground">
            {proofs} proof{proofs === 1 ? "" : "s"}
          </span>{" "}
          from local storage. The proofs are already issued, so clearing them removes
          your only copy — this cannot be undone, and the next run starts a fresh hash
          chain with no previous digest.
        </p>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setClearOpen(false)}
            className="cursor-pointer rounded-md border border-border-strong bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-muted-strong transition-colors duration-150 hover:text-foreground active:scale-[0.97]"
          >
            Keep the ledger
          </button>
          <button
            type="button"
            onClick={clearLedger}
            className="cursor-pointer rounded-md border border-sim/50 bg-sim/15 px-3 py-1.5 text-[11px] font-semibold text-sim transition-colors duration-150 hover:bg-sim/25 active:scale-[0.97]"
          >
            Yes, clear it
          </button>
        </div>
      </div>
    </>
  );
}

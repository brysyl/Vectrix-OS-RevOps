import { useCallback, useEffect, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { ScrollText } from "lucide-react";
import { shortHash } from "../lib/canonical";
import { useVectrix } from "../store/useVectrix";
import { cx, formatRelative } from "../lib/util";
import { EmptyState, ModeChip, Panel, Skeleton, StatusChip } from "./ui";

/**
 * The ledger is a single-select listbox. Picking a run is the core action of the
 * whole workspace, so it has to work without a mouse.
 *
 * Roving tabindex: exactly one option owns the list's tab stop — the selected
 * run, or the first run when nothing is selected yet. Tab reaches the ledger
 * once and Tab again leaves it; the arrow keys move within. That is the pattern
 * screen readers expect from a listbox, and it keeps a long ledger from putting
 * fifty stops in the tab order.
 *
 * `aria-selected` carries the selection to assistive tech, and `aria-current`
 * marks the run the detail panes are currently showing. The accent bar on the
 * selected card means the state is never conveyed by colour alone.
 */
export function LedgerPanel({ className }: { className?: string }) {
  const runs = useVectrix((state) => state.runs);
  const hydrated = useVectrix((state) => state.hydrated);
  const selectedRunId = useVectrix((state) => state.selectedRunId);
  const selectRun = useVectrix((state) => state.selectRun);
  const runScenario = useVectrix((state) => state.runScenario);

  const listRef = useRef<HTMLUListElement>(null);

  const selectedIndex = runs.findIndex((run) => run.id === selectedRunId);
  // Where the single tab stop lives when nothing (or nothing valid) is selected.
  const tabStopIndex = selectedIndex === -1 ? 0 : selectedIndex;

  const focusOption = useCallback((index: number) => {
    const options = listRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
    const target = options?.[index];
    if (!target) return;
    target.focus();
    // focus() only scrolls as far as it thinks is necessary; naming the block
    // stops a long ledger from jumping a whole page for a one-row move.
    target.scrollIntoView({ block: "nearest" });
  }, []);

  /*
   * When the selection changes from somewhere else — a run is sealed, the
   * ledger is cleared, a scenario is replayed — drag focus along with it, but
   * only if the list already had focus. A run finishing in the background must
   * never yank a keyboard user out of the payload editor.
   */
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    if (!list.contains(document.activeElement)) return;
    const current = list.querySelector<HTMLElement>('[role="option"][tabindex="0"]');
    if (current && current !== document.activeElement) current.focus();
  }, [selectedRunId, runs.length]);

  const onListKeyDown = (event: ReactKeyboardEvent<HTMLUListElement>) => {
    const count = runs.length;
    if (count === 0) return;

    let next: number;
    switch (event.key) {
      // A vertical listbox moves on Up/Down plus Home/End. Left/Right are
      // deliberately left alone — they belong to horizontally oriented lists.
      case "ArrowDown":
        next = selectedIndex === -1 ? tabStopIndex : (selectedIndex + 1) % count;
        break;
      case "ArrowUp":
        next = selectedIndex === -1 ? tabStopIndex : (selectedIndex - 1 + count) % count;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = count - 1;
        break;
      default:
        // Enter and Space are left to the option's own button behaviour.
        return;
    }

    event.preventDefault();
    const target = runs[next];
    if (!target) return;
    if (target.id !== selectedRunId) selectRun(target.id);
    // The option still holds tabindex="-1" on this tick; programmatic focus
    // works regardless, and the roving stop catches up on the next render.
    focusOption(next);
  };

  return (
    <Panel
      title="Ledger"
      className={cx("min-h-0", className)}
      bodyClassName="min-h-0"
      action={
        <span className="font-mono text-[10px] text-muted tabular-nums">
          {hydrated ? `${runs.length} run${runs.length === 1 ? "" : "s"}` : "—"}
        </span>
      }
    >
      {!hydrated ? (
        <div className="flex flex-col gap-2 p-2">
          <span role="status" className="sr-only">
            Loading runs…
          </span>
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <Skeleton key={index} className="h-14" />
          ))}
        </div>
      ) : runs.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-4 w-4" aria-hidden="true" />}
          title="The ledger is empty"
          body="No run has been sealed yet. Inject a payload and the four-stage pipeline will diagnose it, verify a repair in a real sandbox, and wait for your approval before sealing anything."
          action={
            <button
              type="button"
              onClick={() => void runScenario("SCENARIO_2")}
              className="cursor-pointer rounded-md border border-accent/40 bg-accent/10 px-3 py-1.5 text-[11px] font-medium text-accent transition-colors duration-150 hover:bg-accent/20 active:scale-[0.97]"
            >
              Run Scenario 2
            </button>
          }
        />
      ) : (
        <ul
          ref={listRef}
          role="listbox"
          aria-label="Runs"
          aria-orientation="vertical"
          onKeyDown={onListKeyDown}
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2"
        >
          {runs.map((run, index) => {
            const selected = run.id === selectedRunId;
            return (
              // The listbox may only own options, so the <li> steps out of the
              // accessibility tree and lets the option sit directly inside it.
              <li key={run.id} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  aria-current={selected ? "true" : undefined}
                  tabIndex={index === tabStopIndex ? 0 : -1}
                  onClick={() => selectRun(run.id)}
                  className={cx(
                    "relative flex w-full cursor-pointer flex-col gap-1.5 overflow-hidden rounded-md border px-2.5 py-2 pl-3.5 text-left transition-colors duration-150",
                    selected
                      ? "border-accent/45 bg-accent/[0.08]"
                      : "border-transparent hover:border-border-strong hover:bg-white/[0.04]",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      "absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-accent transition-opacity duration-150",
                      selected ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="flex items-center justify-between gap-2">
                    <StatusChip status={run.status} />
                    <span className="font-mono text-[10px] text-muted">
                      {formatRelative(run.created_at)}
                    </span>
                  </span>
                  <span className="truncate text-[11px] font-medium text-foreground">
                    {run.scenario_label}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <ModeChip mode={run.mode} />
                    <span className="truncate font-mono text-[10px] text-muted">
                      {run.proof?.proof_hash
                        ? shortHash(run.proof.proof_hash, 6, 4)
                        : run.sandbox
                          ? `exit ${run.sandbox.exit_code}`
                          : "no proof"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

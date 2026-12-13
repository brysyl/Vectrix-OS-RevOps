import { useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { prettyJson } from "../lib/canonical";
import { applyOperations, displayPath } from "../lib/engine";
import type { Run } from "../lib/types";
import { cx } from "../lib/util";
import { CopyButton } from "./CopyButton";

type View = "payload" | "normalized";

const VIEWS: View[] = ["payload", "normalized"];
const PANEL_ID = "payload-view-panel";
const tabId = (view: View) => `payload-view-tab-${view}`;

export function PayloadInspector({ run }: { run: Run }) {
  const [view, setView] = useState<View>("payload");
  const tabsRef = useRef<HTMLDivElement | null>(null);

  const driftPath = run.diagnosis?.drift_path ?? null;
  const driftKey = driftPath ? (driftPath.split(".").pop() ?? null) : null;

  const normalized = useMemo(
    () =>
      run.proposal
        ? applyOperations(run.payload, run.proposal.operations)
        : run.payload,
    [run.payload, run.proposal],
  );

  /*
   * Tabs follow the APG pattern. The tablist is a single tab stop and arrows
   * move selection together with focus. Without this a keyboard user can reach
   * the tabs but has no way to switch between them.
   */
  function onTabKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const index = VIEWS.indexOf(view);
    let nextIndex: number;
    switch (event.key) {
      case "ArrowRight":
        nextIndex = (index + 1) % VIEWS.length;
        break;
      case "ArrowLeft":
        nextIndex = (index - 1 + VIEWS.length) % VIEWS.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = VIEWS.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setView(VIEWS[nextIndex]);
    tabsRef.current
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      [nextIndex]?.focus();
  }

  const document = view === "payload" ? run.payload : normalized;
  const text = prettyJson(document);
  const lines = text.split("\n");
  const bytes = new TextEncoder().encode(JSON.stringify(run.payload)).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-2.5 py-2">
        <div
          ref={tabsRef}
          role="tablist"
          aria-label="Payload view"
          aria-orientation="horizontal"
          onKeyDown={onTabKeyDown}
          className="flex rounded border border-border-strong bg-white/[0.03] p-0.5"
        >
          {VIEWS.map((option) => (
            <button
              key={option}
              id={tabId(option)}
              type="button"
              role="tab"
              aria-selected={view === option}
              aria-controls={PANEL_ID}
              tabIndex={view === option ? 0 : -1}
              onClick={() => setView(option)}
              className={cx(
                "cursor-pointer rounded px-2 py-0.5 font-mono text-[10px] transition-colors duration-150",
                view === option
                  ? "bg-accent/15 text-accent"
                  : "text-muted hover:text-foreground",
              )}
            >
              {option === "payload" ? "RECEIVED" : "PROPOSED"}
            </button>
          ))}
        </div>
        <span className="font-mono text-[10px] text-muted tabular-nums">
          {bytes} bytes
        </span>
        <span className="hidden font-mono text-[10px] text-muted md:inline">
          {run.schema_id}
        </span>
        <span className="ml-auto">
          <CopyButton value={text} label="Copy the payload JSON" />
        </span>
      </div>

      {driftPath ? (
        <div className="flex items-start gap-1.5 border-b border-border bg-accent/[0.05] px-2.5 py-1.5">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
          <p className="font-mono text-[10px] text-accent">
            DRIFT AT {displayPath(driftPath)} · {run.diagnosis?.violation_type}
          </p>
        </div>
      ) : null}

      <div
        id={PANEL_ID}
        role="tabpanel"
        aria-labelledby={tabId(view)}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto px-0 py-2 font-mono text-[10.5px] leading-relaxed"
      >
        <ol>
          {lines.map((line, index) => {
            const isDrift = driftKey !== null && line.includes(`"${driftKey}"`);
            return (
              <li
                key={`${view}-${index}`}
                className={cx(
                  "flex gap-2 px-2.5",
                  isDrift && "border-l-2 border-accent bg-accent/[0.07]",
                )}
              >
                {/*
                 * Gutter numbers are visual chrome — read aloud they are a stutter
                 * of digits before every line of JSON.
                 */}
                <span
                  aria-hidden="true"
                  className="w-6 shrink-0 text-right text-muted/60 select-none tabular-nums"
                >
                  {index + 1}
                </span>
                <span
                  className={cx(
                    "whitespace-pre",
                    isDrift ? "text-accent" : "text-muted-strong",
                  )}
                >
                  {line || " "}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

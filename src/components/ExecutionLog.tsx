import { useEffect, useRef } from "react";
import type { LogLine } from "../lib/types";
import { cx } from "../lib/util";

const LEVEL_STYLE: Record<LogLine["level"], { text: string; tag: string; label: string }> = {
  info: { text: "text-muted-strong", tag: "text-muted", label: "INFO" },
  ok: { text: "text-accent", tag: "text-accent", label: " OK " },
  // Amber, not red. Red is reserved for the JSON diff and proof states.
  warn: { text: "text-sim", tag: "text-sim", label: "WARN" },
  error: { text: "text-sim", tag: "bg-sim/15 text-sim", label: "ERR " },
};

export function ExecutionLog({ log, busy }: { log: LogLine[]; busy: boolean }) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const pinned = useRef(true);

  useEffect(() => {
    const node = scroller.current;
    if (!node || !pinned.current) return;
    node.scrollTop = node.scrollHeight;
  }, [log.length]);

  const onScroll = () => {
    const node = scroller.current;
    if (!node) return;
    pinned.current = node.scrollHeight - node.scrollTop - node.clientHeight < 40;
  };

  /*
   * This region is deliberately silent, and that is the whole point of the
   * change. A line lands every few hundred milliseconds during a run, so a
   * polite live region here reads out the entire transcript over the top of
   * everything else the user is doing.
   *
   * role="log" keeps the semantics — it is a log, and assistive tech can walk
   * it line by line — while aria-live="off" overrides the implicit politeness
   * that role would otherwise bring with it. Progress is narrated by the stage
   * stepper above instead, and failures reach the user through the toast
   * region, so nothing is lost by muting the chatter.
   *
   * aria-busy reports that lines are still being appended, and tabIndex makes
   * the scroller reachable without a mouse — which matters more now that the
   * log no longer announces itself.
   */
  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      role="log"
      aria-label="Execution log"
      aria-live="off"
      aria-busy={busy}
      tabIndex={0}
      className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2 font-mono text-[10.5px] leading-relaxed"
    >
      {log.length === 0 ? (
        <p className="text-muted">Awaiting the first event…</p>
      ) : (
        <ol className="flex flex-col gap-0.5">
          {log.map((line) => {
            const style = LEVEL_STYLE[line.level];
            return (
              <li key={line.id} className="animate-log-in flex gap-2">
                <span className="shrink-0 text-muted/70 tabular-nums">
                  {new Date(line.ts).toLocaleTimeString(undefined, {
                    hour12: false,
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
                <span
                  className={cx(
                    "shrink-0 rounded px-1 tracking-wider",
                    style.tag,
                    line.level === "error" && "bg-sim/15",
                  )}
                >
                  {style.label}
                </span>
                <span className={cx("min-w-0 break-words", style.text)}>
                  <span className="text-muted/80">[{line.stage}]</span> {line.text}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

import { Lock, Radio } from "lucide-react";
import { useMemo } from "react";
import { CONNECTORS, STAGE_DEPENDENCIES } from "../lib/scenarios";
import { integrationStates } from "../lib/service";
import { useVectrix } from "../store/useVectrix";
import { cx } from "../lib/util";
import { IntegrationChip, Panel } from "./ui";

export function RegistryPanel({ className }: { className?: string }) {
  const runs = useVectrix((state) => state.runs);
  const selectedRunId = useVectrix((state) => state.selectedRunId);

  const selectedRun = runs.find((run) => run.id === selectedRunId) ?? null;

  const states = useMemo(() => integrationStates(), []);

  // Live dependency highlighting: whatever the run is touching right now.
  const activeStage =
    selectedRun?.stages.find((stage) => stage.state === "active")?.id ?? null;

  const inUse = useMemo(() => {
    if (activeStage) return new Set(STAGE_DEPENDENCIES[activeStage] ?? []);
    if (selectedRun) return new Set<string>([selectedRun.connector_id]);
    return new Set<string>();
  }, [activeStage, selectedRun]);

  return (
    <Panel
      title="Registry · connectors"
      action={
        activeStage ? (
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-accent">
            <Radio className="h-3 w-3 animate-live-pulse" aria-hidden="true" />
            {activeStage} ACTIVE
          </span>
        ) : null
      }
      bodyClassName="min-h-0"
      className={cx("min-h-0", className)}
    >
      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
        {CONNECTORS.map((connector) => {
          const state = states[connector.id];
          const used = inUse.has(connector.id);
          return (
            <li key={connector.id}>
              <div
                className={cx(
                  "flex flex-col gap-1 rounded-md border px-2.5 py-2 transition-colors duration-200",
                  used
                    ? "border-accent/45 bg-accent/[0.07]"
                    : "border-border bg-white/[0.02]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-heading text-[11px] font-semibold text-foreground">
                      {connector.label}
                    </span>
                  </span>
                  {state ? <IntegrationChip status={state.status} /> : null}
                </div>

                <span className="flex flex-wrap items-center gap-1.5 font-mono text-[9.5px] text-muted">
                  <span className="tracking-wider uppercase">{connector.category}</span>
                  {connector.secret_name ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-muted-strong">{connector.secret_name}</span>
                    </>
                  ) : null}
                  {connector.server_only ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        server-only
                      </span>
                    </>
                  ) : null}
                </span>

                <p className="text-[10px] leading-snug text-muted">
                  {state?.note ?? connector.detail}
                </p>

                {used ? (
                  <span className="font-mono text-[9.5] tracking-wider text-accent">
                    IN USE · {activeStage ?? "selected run"}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

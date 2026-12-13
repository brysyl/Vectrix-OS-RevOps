import { useVectrix } from "../store/useVectrix";
import { ApprovalGate } from "./ApprovalGate";
import { ExecutionLog } from "./ExecutionLog";
import { PayloadInspector } from "./PayloadInspector";
import { ProofPanel } from "./ProofPanel";
import { StageStepper } from "./StageStepper";
import { EmptyState, ModeChip, Panel, ScanBar, StatusChip } from "./ui";
import { Boxes, TriangleAlert } from "lucide-react";

const PRIMARY_BUTTON =
  "cursor-pointer rounded-md border border-accent/40 bg-accent/12 px-3 py-1.5 text-[11px] font-semibold text-accent transition-colors duration-150 hover:bg-accent/20 active:scale-[0.97]";

export function WorkspacePanel() {
  const runs = useVectrix((state) => state.runs);
  const selectedRunId = useVectrix((state) => state.selectedRunId);
  const running = useVectrix((state) => state.running);
  const approve = useVectrix((state) => state.approve);
  const reject = useVectrix((state) => state.reject);
  const runScenario = useVectrix((state) => state.runScenario);

  const run = runs.find((item) => item.id === selectedRunId) ?? null;

  if (!run) {
    return (
      <Panel title="Workspace">
        <EmptyState
          icon={<Boxes className="h-4 w-4" aria-hidden="true" />}
          title="No run selected"
          body="Pick a run from the ledger, or inject a payload to open a new one. The pipeline will diagnose the payload, verify a repair inside a sandbox, then hold for your approval before sealing anything."
          action={
            <button
              type="button"
              onClick={() => void runScenario("SCENARIO_2")}
              className={PRIMARY_BUTTON}
            >
              Run Scenario 2 · Mutated Stripe Event
            </button>
          }
        />
      </Panel>
    );
  }

  const scanning = run.stages.some((stage) => stage.state === "active");
  const engineLabel =
    run.diagnosis?.engine === "gemini" ? "Gemini" : "deterministic rule engine";

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <Panel
        title={`Run ${run.id.replace(/^run_/, "")}`}
        action={
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusChip status={run.status} />
            <ModeChip mode={run.mode} />
          </span>
        }
        bodyClassName="gap-2 p-2.5"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-muted">
          <span>
            scenario=<span className="text-muted-strong">{run.scenario}</span>
          </span>
          <span>
            source=<span className="text-muted-strong">{run.source}</span>
          </span>
          <span>
            schema=<span className="text-muted-strong">{run.schema_id}</span>
          </span>
          <span>
            opened=
            <span className="text-muted-strong">
              {new Date(run.created_at).toLocaleTimeString()}
            </span>
          </span>
          {run.retries > 0 ? (
            <span className="text-sim">retries={run.retries}</span>
          ) : null}
        </div>

        <ScanBar active={scanning} />

        <StageStepper stages={run.stages} status={run.status} busy={scanning} />

        {run.diagnosis ? (
          <div className="flex flex-col gap-1.5 rounded border border-border bg-white/[0.02] p-2.5">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-muted">
              <span className="font-heading font-semibold tracking-[0.14em] text-muted-strong uppercase">
                Diagnosis
              </span>
              <span>engine={engineLabel}</span>
              <span>type={run.diagnosis.violation_type}</span>
              <span>confidence={(run.diagnosis.confidence * 100).toFixed(0)}%</span>
            </span>
            <p className="text-[11.5px] leading-relaxed text-foreground">
              {run.diagnosis.root_cause}
            </p>
            <ul className="flex flex-col gap-0.5">
              {run.diagnosis.evidence.slice(0, 6).map((item, index) => (
                <li
                  key={index}
                  className="flex gap-1.5 text-[10.5px] leading-snug text-muted"
                >
                  <span className="text-accent" aria-hidden="true">
                    ·
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {run.error ? (
          <p className="flex items-start gap-1.5 rounded border border-sim/40 bg-sim/[0.06] px-2.5 py-2 text-[11px] leading-relaxed text-sim">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {run.error}
          </p>
        ) : null}
      </Panel>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel
          title="Payload"
          className="h-[320px] lg:h-[360px]"
          bodyClassName="min-h-0"
        >
          <PayloadInspector run={run} />
        </Panel>
        <Panel
          title="Execution log"
          className="h-[320px] lg:h-[360px]"
          bodyClassName="min-h-0"
        >
          <ExecutionLog log={run.log} busy={scanning} />
        </Panel>
      </div>

      <ApprovalGate
        run={run}
        busy={running}
        onApprove={(note) => void approve(note)}
        onReject={(note) => void reject(note)}
      />

      <ProofPanel run={run} />
    </div>
  );
}

import { useState } from "react";
import {
  AlertTriangle,
  Braces,
  Play,
  RefreshCw,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { SCENARIOS } from "../lib/scenarios";
import { useVectrix } from "../store/useVectrix";
import { cx } from "../lib/util";

export function ControlsBar() {
  const [showRaw, setShowRaw] = useState(false);
  const running = useVectrix((state) => state.running);
  const runScenario = useVectrix((state) => state.runScenario);
  const runCustom = useVectrix((state) => state.runCustom);
  const forceFailure = useVectrix((state) => state.forceFailure);
  const setForceFailure = useVectrix((state) => state.setForceFailure);
  const setClearOpen = useVectrix((state) => state.setClearOpen);
  const payloadDraft = useVectrix((state) => state.payloadDraft);
  const setPayloadDraft = useVectrix((state) => state.setPayloadDraft);
  const payloadError = useVectrix((state) => state.payloadError);

  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-border bg-white/[0.03] p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 font-heading text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
          Inject
        </span>

        {SCENARIOS.map((scenario) => (
          <button
            key={scenario.id}
            type="button"
            disabled={running}
            onClick={() => void runScenario(scenario.id)}
            title={scenario.description}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border-strong bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors duration-150 hover:border-accent/50 hover:bg-accent/10 hover:text-accent active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3 w-3" aria-hidden="true" />
            {scenario.short}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setShowRaw((value) => !value)}
          aria-expanded={showRaw}
          aria-controls={showRaw ? "raw-payload-panel" : undefined}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border-strong bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors duration-150 hover:border-accent/50 hover:bg-accent/10 hover:text-accent active:scale-[0.97]"
        >
          <Braces className="h-3 w-3" aria-hidden="true" />
          Raw payload
        </button>

        <span className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={forceFailure}
            onClick={() => setForceFailure(!forceFailure)}
            title="Attempt 1 fails on transient infrastructure so the bounded retry path is exercised."
            className={cx(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors duration-150 active:scale-[0.97]",
              forceFailure
                ? "border-sim/50 bg-sim/10 text-sim"
                : "border-border-strong bg-white/[0.04] text-muted-strong hover:text-foreground",
            )}
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Exercise retry path
            <span className="font-mono text-[10px] opacity-80">
              {forceFailure ? "ON" : "OFF"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setClearOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border-strong bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-muted-strong transition-colors duration-150 hover:border-sim/50 hover:bg-sim/10 hover:text-sim active:scale-[0.97]"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Clear ledger
          </button>
        </span>
      </div>

      {showRaw ? (
        <div
          id="raw-payload-panel"
          className="animate-rise flex flex-col gap-2 border-t border-border pt-2.5"
        >
          <label
            htmlFor="raw-payload"
            className="font-heading text-[10px] font-semibold tracking-[0.16em] text-muted uppercase"
          >
            Raw payload bytes
          </label>
          <textarea
            id="raw-payload"
            value={payloadDraft}
            spellCheck={false}
            onChange={(event) => setPayloadDraft(event.target.value)}
            aria-invalid={payloadError !== null}
            aria-describedby={payloadError ? "raw-payload-error" : "raw-payload-hint"}
            rows={10}
            className={cx(
              "w-full resize-y rounded-md border bg-background/70 px-2.5 py-2 font-mono text-[11px] leading-relaxed text-foreground transition-colors duration-150 outline-none",
              payloadError
                ? "border-sim/60"
                : "border-border-strong focus:border-accent/60",
            )}
          />
          {payloadError ? (
            <p
              id="raw-payload-error"
              className="flex items-start gap-1.5 text-[11px] text-sim"
              role="alert"
            >
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              {payloadError}
            </p>
          ) : (
            <p id="raw-payload-hint" className="text-[11px] text-muted">
              The schema is inferred from the shape. Anything containing{" "}
              <code className="font-mono text-muted-strong">data.object</code> is
              validated against the Stripe charge contract.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => void runCustom("UI")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-accent/40 bg-accent/12 px-2.5 py-1.5 text-[11px] font-semibold text-accent transition-colors duration-150 hover:bg-accent/20 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-3 w-3" aria-hidden="true" />
              Ingest this payload
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => void runCustom("WEBHOOK")}
              title="Deliver through the webhook path so the run opens without you touching the console."
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border-strong bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors duration-150 hover:border-accent/50 hover:bg-accent/10 hover:text-accent active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3 w-3" aria-hidden="true" />
              Send to webhook
            </button>
            <button
              type="button"
              onClick={() => setShowRaw(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-medium text-muted transition-colors duration-150 hover:text-foreground"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Collapse
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

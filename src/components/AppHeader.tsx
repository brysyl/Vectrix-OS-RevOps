import { Check, Copy, KeyRound, Link2 } from "lucide-react";
import { useState } from "react";
import { BACKEND_CONFIGURED } from "../lib/service";
import { useVectrix } from "../store/useVectrix";
import { copyText } from "../lib/util";
import { ModeChip, ShieldMark } from "./ui";

export function AppHeader() {
  const runs = useVectrix((state) => state.runs);
  const setKeysOpen = useVectrix((state) => state.setKeysOpen);
  const [copied, setCopied] = useState(false);

  const headHash = runs.find((run) => run.proof?.proof_hash)?.proof?.proof_hash ?? null;
  const mode = BACKEND_CONFIGURED ? "LIVE" : "SIMULATION";

  const onCopyHash = async () => {
    if (!headHash) return;
    const ok = await copyText(headHash);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface/60 px-4 py-3 backdrop-blur">
      <div className="flex items-center gap-3">
        <ShieldMark />
        <div className="flex flex-col">
          <h1 className="font-heading text-sm font-bold tracking-[0.18em] text-foreground">
            VECTRIX OS
          </h1>
          <p className="hidden text-[11px] text-muted sm:block">
            Self-healing integration orchestrator · cryptographic audit ledger
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {headHash ? (
          <button
            type="button"
            onClick={onCopyHash}
            title="Copy the chain head digest"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-white/[0.03] px-2 py-1 font-mono text-[10px] text-muted-strong transition-colors duration-150 hover:border-accent/40 hover:text-accent"
          >
            <Link2 className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">CHAIN HEAD</span>
            <span className="text-foreground">{headHash.slice(0, 12)}</span>
            {copied ? (
              <Check className="h-3 w-3 text-accent" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        ) : null}

        <ModeChip mode={mode} size="md" />

        <button
          type="button"
          onClick={() => setKeysOpen(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border-strong bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors duration-150 hover:border-accent/50 hover:bg-accent/10 hover:text-accent active:scale-[0.97]"
        >
          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          Configure Keys
        </button>
      </div>
    </header>
  );
}

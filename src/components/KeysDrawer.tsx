import { KeyRound, Lock, ServerCog, Terminal, X } from "lucide-react";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useVectrix } from "../store/useVectrix";
import { CopyButton } from "./CopyButton";
import { IntegrationChip } from "./ui";

/** Documented placeholder, never a hardcoded live value. */
const ENDPOINT =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ??
  "https://<project-ref>.supabase.co";

const CURL = `curl -sS -X POST \\
  "${ENDPOINT}/functions/v1/webhook-ingest" \\
  -H "authorization: Bearer $SUPABASE_ANON_KEY" \\
  -H "content-type: application/json" \\
  -d '{"payload":{"event_type":"settlement.completed","payload":"{\\"txn\\":\\"tx_77\\",\\"gross_amount\\":\\"1299\\",\\"curr\\":\\"USD\\"}"},"source":"WEBHOOK","scenario":"WEBHOOK"}'`;

interface SecretRow {
  name: string;
  status: "LIVE" | "SIMULATION" | "NOT_CONFIGURED";
  transport: string;
  holder: string;
}

const SECRETS: SecretRow[] = [
  {
    name: "GEMINI_API_KEY",
    status: "SIMULATION",
    transport:
      "Sent as the x-goog-api-key request header by the orchestrate edge function. Never a VITE_ variable, so it can never reach the bundle.",
    holder: "orchestrate · drift diagnosis + patch proposal",
  },
  {
    name: "SANDCOVERY_API_KEY",
    status: "SIMULATION",
    transport:
      "Sent as Authorization: Bearer from the sandcovery-execute edge function. The browser never opens a connection to www.sandcovery.com.",
    holder: "sandcovery-execute · sandbox create / exec / destroy",
  },
  {
    name: "WELLKNOWN_API_KEY",
    status: "NOT_CONFIGURED",
    transport:
      "Not implemented. The vendor's documentation is required first — guessing the auth model would produce an integration that silently fails.",
    holder: "phase 2 · tool discovery and hot-binding",
  },
];

export function KeysDrawer() {
  const open = useVectrix((state) => state.keysOpen);
  const setKeysOpen = useVectrix((state) => state.setKeysOpen);
  const ref = useFocusTrap<HTMLDivElement>(open, () => setKeysOpen(false));

  if (!open) return null;

  return (
    <>
      <div
        className="animate-backdrop-in fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
        onClick={() => setKeysOpen(false)}
        aria-hidden="true"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="keys-drawer-title"
        tabIndex={-1}
        className="animate-drawer-in fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-[460px] flex-col border-l border-border-strong bg-surface outline-none"
      >
        <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <span className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-accent" aria-hidden="true" />
            <h2
              id="keys-drawer-title"
              className="font-heading text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase"
            >
              Configure keys
            </h2>
          </span>
          <button
            type="button"
            onClick={() => setKeysOpen(false)}
            aria-label="Close the keys drawer"
            className="cursor-pointer rounded p-1 text-muted transition-colors duration-150 hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <section className="flex flex-col gap-2 rounded-md border border-accent/30 bg-accent/[0.05] p-3">
            <span className="inline-flex items-center gap-1.5 font-heading text-[10px] font-semibold tracking-[0.14em] text-accent uppercase">
              <Lock className="h-3 w-3" aria-hidden="true" />
              There is deliberately no key field here
            </span>
            <p className="text-[11px] leading-relaxed text-muted-strong">
              A password box in this drawer would send the value to the browser, where
              anyone with devtools could read it out of a request header. So keys are
              not entered here — they are stored server-side and read only inside an
              edge function.
            </p>
            <ul className="flex flex-col gap-1 text-[11px] leading-relaxed text-muted">
              <li>
                1. Each key lives in Supabase Secret Manager, not in a{" "}
                <code className="font-mono text-muted-strong">.env</code> file and
                never in client source.
              </li>
              <li>
                2. An edge function reads it with{" "}
                <code className="font-mono text-muted-strong">
                  Deno.env.get(&quot;NAME&quot;)</code>.
              </li>
              <li>
                3. The browser only ever calls your own functions — so{" "}
                <span className="font-mono text-muted-strong">
                  generativelanguage.googleapis.com
                </span>{" "}
                and{" "}
                <span className="font-mono text-muted-strong">
                  www.sandcovery.com
                </span>{" "}
                never appear in the network tab.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="font-heading text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              Required secrets
            </h3>
            {SECRETS.map((secret) => (
              <div
                key={secret.name}
                className="flex flex-col gap-1.5 rounded-md border border-border bg-white/[0.02] p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-foreground">
                    {secret.name}
                  </span>
                  <span className="flex items-center gap-2">
                    <IntegrationChip status={secret.status} />
                    <CopyButton
                      value={secret.name}
                      label={`Copy the secret name ${secret.name}`}
                    />
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] text-muted">
                  <ServerCog className="h-2.5 w-2.5" aria-hidden="true" />
                  {secret.holder}
                </span>
                <p className="text-[10.5px] leading-snug text-muted">
                  {secret.transport}
                </p>
              </div>
            ))}
          </section>

          <section className="flex flex-col gap-2">
            <h3 className="inline-flex items-center gap-1.5 font-heading text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">
              <Terminal className="h-3 w-3" aria-hidden="true" />
              Drive a run from outside the console
            </h3>
            <p className="text-[11px] leading-relaxed text-muted">
              POST a payload at the ingest endpoint and the run appears in the ledger
              without you touching the approval gate. The function answers{" "}
              <code className="font-mono text-muted-strong">OPTIONS</code> preflight,
              since it is called cross-origin from the browser.
            </p>
            <div className="overflow-hidden rounded-md border border-border bg-background/70">
              <div className="flex items-center justify-between gap-2 border-b border-border px-2.5 py-1.5">
                <span className="font-mono text-[10px] text-muted">
                  POST /functions/v1/webhook-ingest
                </span>
                <CopyButton value={CURL} label="Copy the curl snippet" />
              </div>
              <pre className="overflow-x-auto px-2.5 py-2 font-mono text-[10px] leading-relaxed text-muted-strong">
                {CURL}
              </pre>
            </div>
            <p className="text-[10.5px] leading-snug text-muted">
              Both variables come from Environment settings.
              <span className="font-mono text-muted-strong">
                {" "}
                SUPABASE_ANON_KEY
              </span>{" "}
              is publishable and safe to send from a client; the service role key is
              not, and stays inside the function.
            </p>
          </section>

          <section className="flex flex-col gap-1.5 rounded-md border border-sim/30 bg-sim/[0.05] p-3">
            <span className="font-heading text-[10px] font-semibold tracking-[0.14em] text-sim uppercase">
              Current mode: simulation
            </span>
            <p className="text-[11px] leading-relaxed text-muted-strong">
              No backend is connected yet, so the deterministic rule engine is
              diagnosing drift and the sandbox output is simulated but structurally
              faithful. Every surface is badged accordingly — a simulated result is
              never presented as live.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}

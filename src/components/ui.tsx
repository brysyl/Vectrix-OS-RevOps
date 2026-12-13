import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Ban,
  CircleCheck,
  CircleDot,
  Clock,
  LoaderCircle,
  Minus,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import type { IntegrationStatus, RunMode, RunStatus } from "../lib/types";
import type { Kpi, Sentiment } from "../lib/metrics";
import { cx } from "../lib/util";

/* ------------------------------------------------------------------ */
/* Motion preference                                                   */
/* ------------------------------------------------------------------ */

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

export function Panel({
  title,
  action,
  children,
  className,
  bodyClassName,
  as: Tag = "section",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  as?: "section" | "div" | "aside";
}) {
  return (
    <Tag
      className={cx(
        "flex min-h-0 flex-col overflow-hidden rounded-[10px] border border-border bg-white/[0.03]",
        className,
      )}
    >
      {title ? (
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
          <h2 className="font-heading text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
            {title}
          </h2>
          {action}
        </header>
      ) : null}
      <div className={cx("flex min-h-0 flex-1 flex-col", bodyClassName)}>
        {children}
      </div>
    </Tag>
  );
}

/* ------------------------------------------------------------------ */
/* Chips                                                               */
/* ------------------------------------------------------------------ */

type Tone = "accent" | "ok" | "amber" | "muted";

const TONE_CLASS: Record<Tone, string> = {
  accent: "border-accent/35 bg-accent/10 text-accent",
  ok: "border-add/45 bg-add/12 text-add",
  amber: "border-sim/40 bg-sim/12 text-sim",
  muted: "border-border-strong bg-white/5 text-muted-strong",
};

const RUN_STATUS: Record<
  RunStatus,
  { label: string; tone: Tone; icon: "spin" | "check" | "dot" | "clock" | "warn" | "ban" }
> = {
  DRAFT: { label: "DRAFT", tone: "muted", icon: "clock" },
  REASONING: { label: "REASONING", tone: "accent", icon: "spin" },
  PROPOSED: { label: "PROPOSED", tone: "accent", icon: "dot" },
  EXECUTING: { label: "EXECUTING", tone: "accent", icon: "spin" },
  AWAITING_APPROVAL: { label: "AWAITING APPROVAL", tone: "accent", icon: "dot" },
  EXECUTED: { label: "EXECUTED", tone: "accent", icon: "check" },
  PROVEN: { label: "PROVEN", tone: "ok", icon: "check" },
  REJECTED: { label: "REJECTED", tone: "muted", icon: "ban" },
  FAILED: { label: "FAILED", tone: "amber", icon: "warn" },
};

function ChipIcon({ icon }: { icon: string }) {
  const common = "h-3 w-3 shrink-0";
  switch (icon) {
    case "spin":
      return <LoaderCircle className={cx(common, "animate-spin")} aria-hidden="true" />;
    case "check":
      return <CircleCheck className={common} aria-hidden="true" />;
    case "warn":
      return <TriangleAlert className={common} aria-hidden="true" />;
    case "ban":
      return <Ban className={common} aria-hidden="true" />;
    case "clock":
      return <Clock className={common} aria-hidden="true" />;
    default:
      return <CircleDot className={common} aria-hidden="true" />;
  }
}

export function StatusChip({
  status,
  size = "sm",
}: {
  status: RunStatus;
  size?: "sm" | "md";
}) {
  const config = RUN_STATUS[status];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-md border font-mono font-medium whitespace-nowrap",
        size === "md" ? "px-2 py-1 text-[11px]" : "px-1.5 py-0.5 text-[10px]",
        TONE_CLASS[config.tone],
      )}
    >
      <ChipIcon icon={config.icon} />
      {config.label}
    </span>
  );
}

/** LIVE vs SIMULATION. Amber is reserved for degraded/simulated states. */
export function ModeChip({ mode, size = "sm" }: { mode: RunMode; size?: "sm" | "md" }) {
  const isLive = mode === "LIVE";
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-md border font-mono font-medium whitespace-nowrap",
        size === "md" ? "px-2 py-1 text-[11px]" : "px-1.5 py-0.5 text-[10px]",
        isLive ? TONE_CLASS.accent : TONE_CLASS.amber,
      )}
    >
      <span
        className={cx(
          "h-1.5 w-1.5 rounded-full",
          isLive ? "bg-accent animate-live-pulse" : "bg-sim",
        )}
        aria-hidden="true"
      />
      {isLive ? "LIVE API" : "SIMULATION MODE"}
    </span>
  );
}

const INTEGRATION_TONE: Record<IntegrationStatus, Tone> = {
  LIVE: "accent",
  SIMULATION: "amber",
  LOCAL: "muted",
  NOT_SET: "muted",
  NOT_CONFIGURED: "muted",
  PHASE_2: "muted",
};

const INTEGRATION_LABEL: Record<IntegrationStatus, string> = {
  LIVE: "LIVE API",
  SIMULATION: "SIMULATION",
  LOCAL: "LOCAL",
  NOT_SET: "NOT SET",
  NOT_CONFIGURED: "NOT CONFIGURED",
  PHASE_2: "PHASE 2",
};

export function IntegrationChip({ status }: { status: IntegrationStatus }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-wide whitespace-nowrap",
        TONE_CLASS[INTEGRATION_TONE[status]],
      )}
    >
      {INTEGRATION_LABEL[status]}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Animated value                                                      */
/* ------------------------------------------------------------------ */

/**
 * KPI values animate on change. Pure integers count up; anything else
 * (durations, percentages) plays a short rise. Reduced motion renders the
 * final value immediately.
 */
export function AnimatedValue({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const numeric = /^\d+$/.test(value) ? Number(value) : null;
  const previous = useRef<number | null>(numeric);
  const [display, setDisplay] = useState<number>(numeric ?? 0);

  useEffect(() => {
    if (numeric === null) return;
    const from = previous.current ?? numeric;
    previous.current = numeric;
    if (from === numeric || prefersReducedMotion()) {
      setDisplay(numeric);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 520);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (numeric - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [numeric]);

  if (numeric === null) {
    return (
      <span key={value} className={cx("inline-block animate-rise", className)}>
        {value}
      </span>
    );
  }
  return <span className={className}>{display}</span>;
}

/* ------------------------------------------------------------------ */
/* Metric card                                                         */
/* ------------------------------------------------------------------ */

const SENTIMENT_CLASS: Record<Sentiment, string> = {
  // Deliberately NOT red/green — those are reserved for the diff and proof.
  positive: "text-accent",
  negative: "text-sim",
  neutral: "text-muted",
};

export function MetricCard({ kpi }: { kpi: Kpi }) {
  const TrendIcon =
    kpi.direction === "up"
      ? TrendingUp
      : kpi.direction === "down"
        ? TrendingDown
        : Minus;

  return (
    <div className="flex flex-col gap-1 rounded-[10px] border border-border bg-white/[0.03] px-3 py-2.5">
      <span className="font-heading text-[10px] font-semibold tracking-[0.16em] text-muted uppercase">
        {kpi.label}
      </span>
      <AnimatedValue
        value={kpi.value}
        className="font-heading text-xl font-semibold tabular-nums text-foreground"
      />
      <span className="text-[11px] leading-tight text-muted">{kpi.context}</span>
      <span
        className={cx(
          "inline-flex items-center gap-1 text-[10px] font-medium",
          SENTIMENT_CLASS[kpi.sentiment],
        )}
      >
        <TrendIcon className="h-3 w-3" aria-hidden="true" />
        {kpi.delta}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Empty state, skeleton, scan bar                                     */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-strong bg-white/5 text-muted">
        {icon}
      </div>
      <p className="font-heading text-sm font-semibold text-foreground">{title}</p>
      <p className="max-w-sm text-xs leading-relaxed text-muted">{body}</p>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cx("animate-pulse rounded-md bg-white/[0.06]", className)}
      aria-hidden="true"
    />
  );
}

export function ScanBar({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <div
      className="relative h-[3px] w-full overflow-hidden rounded-full bg-white/5"
      role="progressbar"
      aria-label="Sandbox execution in progress"
    >
      <div className="absolute inset-y-0 w-1/4 animate-scan rounded-full bg-accent/70" />
    </div>
  );
}

export function ShieldMark() {
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent/30 bg-accent/10 text-accent">
      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

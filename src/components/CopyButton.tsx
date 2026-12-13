import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { copyText, cx } from "../lib/util";

export function CopyButton({
  value,
  label,
  className,
  onCopied,
}: {
  value: string;
  label: string;
  className?: string;
  onCopied?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const onClick = async () => {
    const ok = await copyText(value);
    if (!ok) return;
    setCopied(true);
    onCopied?.();
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <button
      type="button"
      onClick={() => void onClick()}
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex cursor-pointer items-center gap-1 rounded border border-border-strong bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-muted-strong transition-colors duration-150 hover:border-accent/50 hover:text-accent active:scale-[0.97]",
        className,
      )}
    >
      {copied ? (
        <Check className="h-3 w-3 text-accent" aria-hidden="true" />
      ) : (
        <Copy className="h-3 w-3" aria-hidden="true" />
      )}
      {copied ? "COPIED" : "COPY"}
    </button>
  );
}

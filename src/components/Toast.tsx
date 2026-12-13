import { useEffect, useRef, useState } from "react";
import { CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { useVectrix } from "../store/useVectrix";
import type { ToastMessage } from "../store/useVectrix";
import { cx } from "../lib/util";

const KIND_STYLE = {
  ok: {
    border: "border-accent/40",
    text: "text-accent",
    icon: <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  info: {
    border: "border-border-strong",
    text: "text-muted-strong",
    icon: <Info className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  warn: {
    border: "border-sim/40",
    text: "text-sim",
    icon: <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  error: {
    border: "border-sim/50",
    text: "text-sim",
    icon: <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
} as const;

/** Exits are deliberately shorter than entrances: dismissed UI gets out of the way. */
const EXIT_MS = 140;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function Toast() {
  const toast = useVectrix((state) => state.toast);
  const dismissToast = useVectrix((state) => state.dismissToast);

  // The rendered toast deliberately outlives the store value by one exit
  // animation, so a dismissal plays out instead of vanishing mid-frame.
  const [shown, setShown] = useState<ToastMessage | null>(toast);
  const [leaving, setLeaving] = useState(false);
  const shownRef = useRef<ToastMessage | null>(toast);

  useEffect(() => {
    if (toast) {
      shownRef.current = toast;
      setLeaving(false);
      setShown(toast);
      return;
    }
    if (!shownRef.current) return;
    setLeaving(true);
    const timer = window.setTimeout(
      () => {
        shownRef.current = null;
        setShown(null);
        setLeaving(false);
      },
      // Reduced motion keeps a short fade (see index.css) rather than skipping
      // the exit outright, so the element must stay mounted long enough to play.
      prefersReducedMotion() ? 120 : EXIT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Escape dismisses a notification — but never steals it from an open modal.
  useEffect(() => {
    if (!shown) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      dismissToast();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [shown, dismissToast]);

  const style = shown ? KIND_STYLE[shown.kind] : null;

  return (
    /*
     * The live region is rendered unconditionally so it already exists in the
     * accessibility tree when a message arrives. A region created together with
     * its content is frequently not announced at all.
     */
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed right-3 bottom-3 z-50 flex w-[min(380px,calc(100vw-1.5rem))] justify-end"
    >
      {shown && style ? (
        /*
         * Keyed on the toast id so a new message mounts a fresh element and
         * replays the entrance, rather than silently swapping text in place.
         */
        <div
          key={shown.id}
          className={cx(
            "pointer-events-auto flex w-full items-start gap-2.5 rounded-[10px] border bg-surface/95 px-3 py-2.5 shadow-2xl backdrop-blur",
            leaving ? "animate-toast-out" : "animate-toast-in",
            style.border,
          )}
        >
          <span className={cx("mt-0.5", style.text)}>{style.icon}</span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="font-heading text-[12px] font-semibold text-foreground">
              {shown.title}
            </p>
            {shown.body ? (
              <p className="text-[11px] leading-relaxed text-muted">{shown.body}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss this notification"
            className="ml-auto cursor-pointer rounded p-0.5 text-muted transition-colors duration-150 hover:text-foreground active:scale-[0.97]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

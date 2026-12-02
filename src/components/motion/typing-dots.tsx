import { cn } from "@/lib/utils";

/**
 * Three dots for "someone is thinking": the patient, the examiner. Shaped like
 * the reply bubble it stands in for, so the answer takes its place.
 */
export function TypingDots({
  label,
  className,
}: {
  /** What a screen reader hears, e.g. "The patient is thinking". */
  label: string;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn(
        "animate-rise inline-flex items-center gap-1 rounded-card border-2 border-line bg-surface px-4 py-4",
        className,
      )}
    >
      <span className="typing-dot size-1.5 rounded-full bg-ink-subtle" />
      <span className="typing-dot size-1.5 rounded-full bg-ink-subtle" />
      <span className="typing-dot size-1.5 rounded-full bg-ink-subtle" />
    </span>
  );
}

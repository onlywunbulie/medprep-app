import Link from "next/link";
import type { Icon } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";

/** Each section's own colour, as the navigation uses it. */
const TONES = {
  primary: "bg-primary-soft text-primary",
  blue: "bg-blue-soft text-blue",
  purple: "bg-purple-soft text-purple",
  pink: "bg-pink-soft text-pink",
  amber: "bg-amber-soft text-amber",
  green: "bg-green-soft text-green",
} as const;

/**
 * What a screen shows when there is nothing on it yet.
 *
 * Always the same shape, so an empty screen never reads as a broken one: an
 * icon in the section's colour, a short title, one line of help, and — when
 * there is an obvious next step — one button that takes it.
 */
export function EmptyState({
  icon: Icon,
  tone = "primary",
  title,
  action,
  children,
  className,
}: {
  icon: Icon;
  tone?: keyof typeof TONES;
  title: string;
  action?: { href: string; label: string };
  /** One line of help. */
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-card border-2 border-dashed border-line p-8 text-center",
        className,
      )}
    >
      <span
        className={cn(
          "mx-auto flex size-14 items-center justify-center rounded-full",
          TONES[tone],
        )}
      >
        <Icon className="size-7" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-bold">{title}</h2>
      <p className="mx-auto mt-2 max-w-sm text-ink-muted">{children}</p>
      {action && (
        <Link
          href={action.href}
          className="btn btn-primary mt-6"
        >
          {action.label}
        </Link>
      )}
    </section>
  );
}

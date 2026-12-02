"use client";

import { useCallback, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { CheckIcon } from "@phosphor-icons/react/ssr";

import { setLevel } from "@/app/actions/quiz";
import { Sheet } from "@/components/motion/sheet";
import { usePresence } from "@/lib/motion";
import { SHEET_DELAY_MS, useRoomy } from "@/lib/use-roomy";
import { cn } from "@/lib/utils";

const LEVELS = [100, 200, 300, 400, 500, 600];

/**
 * Year selector, a single control beside the streak counter.
 *
 * Our own menu rather than a native `<select>`: on a phone the select opened
 * the system's list in the middle of the screen, a pop-up, and left a browser
 * outline on the control. Now it works like the streak: a bottom sheet on a
 * phone, a panel dropping under the button with a mouse.
 */
export function LevelMenu({ current }: { current: number }) {
  const roomy = useRoomy();
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();
  // Shows the new year at once; the page catches up when the save lands.
  const [shown, setShown] = useOptimistic(current);

  const close = useCallback(() => setOpen(false), []);

  function choose(level: number) {
    setOpen(false);
    if (level === shown) return;
    startTransition(async () => {
      setShown(level);
      await setLevel(level);
    });
  }

  const trigger = (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`Your year: ${shown}L. Change it`}
      onClick={() => {
        if (roomy) setOpen((wasOpen) => !wasOpen);
        else window.setTimeout(() => setOpen(true), SHEET_DELAY_MS);
      }}
      className="btn btn-secondary btn-sm btn-chip"
    >
      {shown}L
    </button>
  );

  return roomy ? (
    <DropPanel open={open} onClose={close} trigger={trigger}>
      <LevelList shown={shown} onChoose={choose} />
    </DropPanel>
  ) : (
    <>
      {trigger}
      <Sheet open={open} onClose={close} label="Your year">
        <p className="eyebrow mb-2 text-ink-subtle">Your year</p>
        <LevelList shown={shown} onChoose={choose} />
      </Sheet>
    </>
  );
}

/* ─── Mouse ───────────────────────────────────────────────────────────────────
   Opens on click, not hover: it is a setting, not a glance. Closes on a click
   elsewhere, on Escape, or when a year is chosen. */

function DropPanel({
  open,
  onClose,
  trigger,
  children,
}: {
  open: boolean;
  onClose: () => void;
  trigger: React.ReactNode;
  children: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const { mounted, leaving } = usePresence(open, 200);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onDown = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open, onClose]);

  return (
    <div ref={root} className="relative">
      {trigger}

      {mounted && (
        <div
          data-leaving={leaving || undefined}
          className={cn(
            "drop-panel absolute right-0 top-full z-40 pt-2",
            !leaving && "animate-drop",
          )}
        >
          <div
            role="dialog"
            aria-label="Your year"
            className="relative w-40 rounded-card border-2 border-line bg-surface p-2 shadow-lg"
          >
            {/* Same arrow as the streak panel. */}
            <span
              aria-hidden
              className="absolute -top-[7px] right-5 size-3 rotate-45 rounded-tl-sm border-l-2 border-t-2 border-line bg-surface"
            />
            {children}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Content ─────────────────────────────────────────────────────────────── */

function LevelList({
  shown,
  onChoose,
}: {
  shown: number;
  onChoose: (level: number) => void;
}) {
  return (
    <ul className="space-y-1">
      {LEVELS.map((level) => {
        const selected = level === shown;
        return (
          <li key={level}>
            <button
              type="button"
              aria-current={selected || undefined}
              onClick={() => onChoose(level)}
              className={cn(
                "flex min-h-12 w-full items-center justify-between rounded-xl px-4 text-base font-bold",
                selected
                  ? "bg-primary-soft text-primary"
                  : "text-ink hover:bg-raised",
              )}
            >
              {level}L
              {selected && <CheckIcon aria-hidden className="size-5" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

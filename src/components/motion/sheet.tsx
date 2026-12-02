"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { usePresence } from "@/lib/motion";

/** Movement before a drag starts, so a tap never moves the sheet. */
const DRAG_START_PX = 8;
/** Pulled this far, or flicked, and it closes. Less, and it springs back. */
const CLOSE_PX = 30;
const FLICK_PX_PER_MS = 0.5;

/**
 * A bottom sheet for phones.
 *
 * Rises from the bottom on the spring over a dim that eases in, and lowers
 * away when closed. It closes the way it came: swipe it down, tap the dim, or
 * press Escape. A short pull that does not reach the threshold springs back.
 * The page behind is frozen while it is open.
 *
 * The panel takes every touch for the drag, so keep its contents short enough
 * not to need scrolling.
 */
export function Sheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: React.ReactNode;
}) {
  const { mounted, leaving } = usePresence(open);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    startY: number;
    startX: number;
    startAt: number;
    active: boolean;
    dy: number;
  } | null>(null);

  // Freeze the page behind, and close on Escape.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;

  function onPointerDown(event: React.PointerEvent) {
    drag.current = {
      startY: event.clientY,
      startX: event.clientX,
      startAt: performance.now(),
      active: false,
      dy: 0,
    };
  }

  function onPointerMove(event: React.PointerEvent) {
    const state = drag.current;
    const element = panel.current;
    if (!state || !element) return;

    const dy = event.clientY - state.startY;
    const dx = event.clientX - state.startX;

    if (!state.active) {
      // Locked to one direction once it starts: a sideways move is not a
      // close, and a tap is not a drag.
      if (Math.abs(dx) > DRAG_START_PX && Math.abs(dx) > Math.abs(dy)) {
        drag.current = null;
        return;
      }
      if (dy < DRAG_START_PX) return;
      state.active = true;
      element.setPointerCapture(event.pointerId);
      element.style.transition = "none";
    }

    state.dy = Math.max(0, dy - DRAG_START_PX);
    element.style.transform = `translateY(${state.dy}px)`;
  }

  function onPointerUp() {
    const state = drag.current;
    const element = panel.current;
    drag.current = null;
    if (!state?.active || !element) return;

    const elapsed = Math.max(1, performance.now() - state.startAt);
    const flicked = state.dy / elapsed > FLICK_PX_PER_MS;

    if (state.dy > CLOSE_PX || flicked) {
      // Leaves from where the finger let go; the CSS departure adds the rest.
      onClose();
      return;
    }

    // Not far enough: back into place on the spring, ignoring flick speed.
    element.style.transition =
      "transform var(--spring-duration) var(--spring)";
    element.style.transform = "";
  }

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div
        aria-hidden
        data-leaving={leaving || undefined}
        onClick={onClose}
        className="sheet-dim absolute inset-0 bg-ink/40"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        data-leaving={leaving || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="sheet-panel absolute inset-x-0 bottom-0 touch-none rounded-t-sheet bg-surface px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-lg outline-none"
      >
        <div
          aria-hidden
          className="mx-auto mb-4 h-1 w-10 rounded-sm bg-line-strong"
        />
        {children}
      </div>
    </div>,
    document.body,
  );
}

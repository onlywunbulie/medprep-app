"use client";

import { useEffect, useRef } from "react";

import { mountCard, type MomentData } from "@/lib/celebrate/scenes";
import type { MomentId } from "@/lib/celebrate/settings";

/**
 * A result card that plays one of the owner's saved moments in place.
 * Buttons inside call `handlers` by name ("primary", "secondary").
 */
export function CelebrationCard<K extends MomentId>({
  id,
  data,
  handlers,
}: {
  id: K;
  data: MomentData[K];
  handlers: Partial<Record<string, () => void>>;
}) {
  const host = useRef<HTMLDivElement>(null);
  // Latest handlers without replaying the moment when they change.
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  // Played once per mount; the data a result shows does not change under it.
  const snapshot = useRef(data);
  useEffect(() => {
    if (!host.current) return;
    const proxy = new Proxy({} as Record<string, () => void>, {
      get: (_t, key: string) => () => latest.current[key]?.(),
    });
    return mountCard(host.current, id, snapshot.current, proxy);
  }, [id]);

  return <div ref={host} className="animate-rise-lg" />;
}

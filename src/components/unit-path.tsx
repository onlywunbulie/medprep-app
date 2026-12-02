import type { CSSProperties } from "react";

import { RING_STROKE, ringGeometry } from "@/components/node-geometry";
import { UnitNodeButton } from "@/components/unit-node";
import type { NodeStatus, TopicUnit } from "@/lib/learning/units";

/**
 * The path: a topic's units, each a short run of lesson nodes ending in a
 * quiz.
 *
 * The winding offset is decorative but earns its place — it makes the column
 * read as a sequence with a direction, which a straight stack of identical
 * nodes does not.
 *
 * State is told by colour, by the ring on a partly-finished quiz, and by the
 * floating indicator on the current node. Because colour cannot be the only
 * channel, each node's accessible name spells out its status, and its card
 * gives the full detail on click.
 */

const NODE_STYLES: Record<NodeStatus, string> = {
  done: "bg-green text-on-primary [--node-edge:#0d5233]",
  current: "bg-primary text-on-primary [--node-edge:var(--primary-active)]",
  open: "bg-primary text-on-primary [--node-edge:var(--primary-active)]",
  // Flat and colourless against every other state, all of which are
  // saturated. Reads as unavailable before any label is read.
  locked: "bg-raised text-line-strong [--node-edge:var(--line-strong)]",
};

const OFFSETS = [0, 64, 100, 64, 0, -64, -100, -64];

export function UnitPath({
  units,
  topicName,
  quizProgress = 0,
}: {
  units: TopicUnit[];
  topicName: string;
  /** 0..1 through the topic's question bank, for the ring on a quiz node. */
  quizProgress?: number;
}) {
  // Where each unit starts in the flat run of nodes, so the winding offset
  // continues across unit boundaries rather than resetting. Derived rather
  // than counted with a mutable variable, which is impure during render.
  const unitStart = (unitIndex: number) =>
    units.slice(0, unitIndex).reduce((total, u) => total + u.nodes.length, 0);

  return (
    <div>
      {units.map((unit, unitIndex) => (
        <section key={unit.number}>
          <UnitDivider
            title={`${topicName} · ${unit.title}`}
            blurb={unit.blurb}
          />

          <ol className="flex flex-col items-center">
            {unit.nodes.map((node, nodeIndex) => {
              const offset =
                OFFSETS[(unitStart(unitIndex) + nodeIndex) % OFFSETS.length];

              const showRing =
                node.kind === "quiz" &&
                node.status === "current" &&
                quizProgress > 0;

              return (
                <li
                  key={node.href + node.objectiveIndex}
                  className="relative flex flex-col items-center pb-10"
                  // The swing is published as a variable and then used for
                  // `left`, rather than being written twice: the node card
                  // reads it to cancel the swing out and stay centred, and the
                  // two must not be able to drift apart.
                  style={
                    {
                      "--node-offset": `calc(${offset}px * var(--path-swing))`,
                      left: "var(--node-offset)",
                    } as CSSProperties
                  }
                >
                  <div className="relative">
                    {showRing && <ProgressRing progress={quizProgress} />}
                    <UnitNodeButton
                      node={node}
                      className={NODE_STYLES[node.status]}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** Rules either side of the unit name, with a line on what it covers. */
function UnitDivider({ title, blurb }: { title: string; blurb: string }) {
  return (
    <div className="mb-8 mt-2">
      <div className="flex items-center gap-3">
        <span className="h-px min-w-4 flex-1 bg-line" />
        <span className="eyebrow min-w-0 text-center text-ink-subtle">{title}</span>
        <span className="h-px min-w-4 flex-1 bg-line" />
      </div>
      <p className="mx-auto mt-2 max-w-sm text-center text-sm text-ink-subtle">
        {blurb}
      </p>
    </div>
  );
}

/** An elliptical arc sized to sit just outside the node. */
function ProgressRing({ progress }: { progress: number }) {
  const { width, height, path, perimeter } = ringGeometry();
  const filled = Number.isFinite(progress)
    ? Math.min(1, Math.max(0, progress))
    : 0;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
    >
      <path d={path} fill="none" stroke="var(--line)" strokeWidth={RING_STROKE} />
      <path
        d={path}
        fill="none"
        stroke="var(--primary)"
        strokeWidth={RING_STROKE}
        strokeLinecap="round"
        strokeDasharray={perimeter}
        strokeDashoffset={perimeter * (1 - filled)}
      />
    </svg>
  );
}

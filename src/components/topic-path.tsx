import type { CSSProperties } from "react";

import { RING_STROKE, ringGeometry } from "@/components/node-geometry";
import { TopicNode } from "@/components/topic-node";
import type { RoadmapTopic } from "@/lib/learning/roadmap";
import type { TopicStatus } from "@/lib/learning/path";

/**
 * A course overview: its topics as a winding run of nodes.
 *
 * Used on `/learn/[courseId]`, which is no longer the main way in — the
 * dashboard shows the current topic broken into units, and that is the path
 * she actually follows. This gives a view of a whole course, for direct links
 * and for looking back at one already passed.
 *
 * Every node carries the same pill; state is told by colour, by the progress
 * ring, and by the floating indicator on the current one. Because colour
 * cannot be the only channel, each node's accessible name spells the status
 * out, and its card gives the name and position on click.
 */

/**
 * Fill and edge per status. The edge feeds `--node-edge`, which the
 * `node-press` and `node-hover` utilities use for every depress depth.
 */
const NODE_STYLES: Record<TopicStatus, string> = {
  mastered: "bg-amber text-on-primary [--node-edge:#8a5a12]",
  passed: "bg-green text-on-primary [--node-edge:#0d5233]",
  in_progress: "bg-primary text-on-primary [--node-edge:var(--primary-active)]",
  open: "bg-primary text-on-primary [--node-edge:var(--primary-active)]",
  // Flat and colourless against every other state, all of which are
  // saturated. Reads as unavailable at a glance, before any label is read.
  locked: "bg-raised text-line-strong [--node-edge:var(--line-strong)]",
};

const OFFSETS = [0, 64, 100, 64, 0, -64, -100, -64];

export function TopicPath({ topics }: { topics: RoadmapTopic[] }) {
  const nextUp = topics.find(
    (topic) => topic.status !== "passed" && topic.status !== "mastered",
  );

  return (
    <ol className="flex flex-col items-center">
      {topics.map((topic, index) => (
        <li
          key={topic.id}
          className="relative flex flex-col items-center pb-10"
          // Published as a variable, then used for `left` — see the note on
          // the unit path. The card reads it to cancel the swing out.
          style={
            {
              "--node-offset": `calc(${OFFSETS[index % OFFSETS.length]}px * var(--path-swing))`,
              left: "var(--node-offset)",
            } as CSSProperties
          }
        >
          <div className="relative">
            {/* Partial progress is drawn as an arc around the node, so a topic
                she walked away from halfway still shows how far she got. Only
                for genuinely partial work — a full or empty ring is noise. */}
            {topic.status === "in_progress" && topic.progress > 0 && (
              <ProgressRing progress={topic.progress} />
            )}

            <TopicNode
              topic={topic}
              number={index + 1}
              total={topics.length}
              isNext={topic.id === nextUp?.id}
              className={NODE_STYLES[topic.status]}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * An elliptical arc sized to sit just outside the node.
 *
 * An ellipse rather than a circle because the node is wider than it is tall; a
 * circular ring around it would sit tight at the sides and loose above. SVG
 * gives no perimeter for an ellipse, so `strokeDasharray` needs one computed —
 * Ramanujan's approximation is exact enough at this size that no eye could
 * tell.
 */
function ProgressRing({ progress }: { progress: number }) {
  const { width, height, path, perimeter } = ringGeometry();
  const filled = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;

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

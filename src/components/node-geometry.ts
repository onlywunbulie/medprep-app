/**
 * Node dimensions, shared by the path (a server component) and the node
 * itself (a client component).
 *
 * In its own module on purpose. These constants used to be exported from
 * `topic-node.tsx`, which carries `"use client"` — and a server component
 * importing a value across that boundary does not get the value. Next replaces
 * the module with client *references*, so on the server `NODE_W` was not 70
 * but a proxy, and the arithmetic built from it produced `NaN` attributes on
 * the SVG ring.
 *
 * The rule this file exists to keep: anything both sides need must live in a
 * module with no `"use client"` directive of its own.
 */

/** Wider than tall, so the run of nodes reads as a path rather than a column. */
export const NODE_W = 62;
export const NODE_H = 58;

/** Thickness of the progress arc drawn around a partly-finished node. */
export const RING_STROKE = 5;

/** Gap between the node's edge and the ring. */
export const RING_GAP = 8;

export interface RingGeometry {
  width: number;
  height: number;
  /** Path starting at twelve o'clock, sweeping clockwise. */
  path: string;
  perimeter: number;
}

/**
 * The ring drawn around a partly-finished node.
 *
 * Two arcs rather than an `<ellipse>` element: an ellipse always begins its
 * stroke at three o'clock, and the usual fix — rotating the SVG by -90° —
 * would tip the wide axis vertical and stop it matching the node underneath.
 *
 * SVG offers no perimeter for an ellipse, and `strokeDasharray` needs one, so
 * it comes from Ramanujan's approximation. At this size the error is far below
 * a pixel.
 *
 * Throws on a non-finite result. This computation previously produced `NaN`
 * silently — the dimensions were imported across a `"use client"` boundary and
 * arrived as proxies rather than numbers — and React rendered the broken
 * attribute with only a console warning. Failing loudly is cheaper to find.
 */
export function ringGeometry(): RingGeometry {
  const width = NODE_W + RING_STROKE * 2 + RING_GAP;
  const height = NODE_H + RING_STROKE * 2 + RING_GAP;
  const rx = (width - RING_STROKE) / 2;
  const ry = (height - RING_STROKE) / 2;

  const h = (rx - ry) ** 2 / (rx + ry) ** 2;
  const perimeter =
    Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));

  if (!Number.isFinite(perimeter)) {
    throw new Error(
      `Ring geometry is not a number (rx=${rx}, ry=${ry}). The node ` +
        `dimensions are probably being imported across a "use client" boundary.`,
    );
  }

  const cx = width / 2;
  const cy = height / 2;

  return {
    width,
    height,
    perimeter,
    path: [
      `M ${cx} ${cy - ry}`,
      `A ${rx} ${ry} 0 0 1 ${cx} ${cy + ry}`,
      `A ${rx} ${ry} 0 0 1 ${cx} ${cy - ry}`,
    ].join(" "),
  };
}

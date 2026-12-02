import { describe, expect, it } from "vitest";

import { NODE_H, NODE_W, RING_STROKE, ringGeometry } from "./node-geometry";

/**
 * These guard a bug that shipped and only surfaced as a console warning: the
 * node dimensions were imported across a `"use client"` boundary, arrived as
 * proxies rather than numbers, and every derived value became `NaN`. React
 * rendered the broken SVG attributes anyway.
 */
describe("ringGeometry", () => {
  const ring = ringGeometry();

  it("produces finite numbers for every attribute the SVG needs", () => {
    expect(Number.isFinite(ring.width)).toBe(true);
    expect(Number.isFinite(ring.height)).toBe(true);
    expect(Number.isFinite(ring.perimeter)).toBe(true);
    expect(ring.path).not.toContain("NaN");
  });

  it("sits outside the node on both axes", () => {
    expect(ring.width).toBeGreaterThan(NODE_W + RING_STROKE);
    expect(ring.height).toBeGreaterThan(NODE_H + RING_STROKE);
  });

  it("approximates the perimeter between the two bounding circles", () => {
    // Ramanujan's result must fall between the circles inscribed around the
    // minor and major axes — a cheap check that catches an inverted formula.
    const rx = (ring.width - RING_STROKE) / 2;
    const ry = (ring.height - RING_STROKE) / 2;

    expect(ring.perimeter).toBeGreaterThan(2 * Math.PI * Math.min(rx, ry));
    expect(ring.perimeter).toBeLessThan(2 * Math.PI * Math.max(rx, ry));
  });

  it("starts the arc at twelve o'clock so the ring fills from the top", () => {
    const cx = ring.width / 2;
    const ry = (ring.height - RING_STROKE) / 2;

    expect(ring.path.startsWith(`M ${cx} ${ring.height / 2 - ry}`)).toBe(true);
  });
});

import { describe, expect, it } from "vitest";

import { localDate, nextStreak, streakRanOut } from "./streak";

/**
 * Streak arithmetic is calendar arithmetic, which is where off-by-one bugs
 * live. These cases are the ones that would actually annoy a user: studying
 * twice in a day, crossing a month boundary, and the freeze allowance.
 */
describe("nextStreak", () => {
  const base = {
    current: 5,
    longest: 10,
    lastActiveDate: "2026-03-10",
    freezesRemaining: 2,
  };

  it("does not double-count a second session on the same day", () => {
    const result = nextStreak(base, "2026-03-10");
    expect(result.current).toBe(5);
    expect(result.freezesRemaining).toBe(2);
  });

  it("extends the streak on a consecutive day", () => {
    const result = nextStreak(base, "2026-03-11");
    expect(result.current).toBe(6);
    expect(result.freezeUsed).toBe(false);
    expect(result.freezesRemaining).toBe(2);
  });

  it("starts at 1 for a brand new user", () => {
    const result = nextStreak(
      { current: 0, longest: 0, lastActiveDate: null, freezesRemaining: 2 },
      "2026-03-10",
    );
    expect(result.current).toBe(1);
    expect(result.longest).toBe(1);
  });

  it("spends one freeze to bridge a single missed day", () => {
    const result = nextStreak(base, "2026-03-12");
    expect(result.current).toBe(6);
    expect(result.freezeUsed).toBe(true);
    expect(result.freezesRemaining).toBe(1);
  });

  it("spends two freezes to bridge two missed days", () => {
    const result = nextStreak(base, "2026-03-13");
    expect(result.current).toBe(6);
    expect(result.freezeUsed).toBe(true);
    expect(result.freezesRemaining).toBe(0);
  });

  it("resets when the gap exceeds the freezes available", () => {
    const result = nextStreak(base, "2026-03-14");
    expect(result.current).toBe(1);
    expect(result.freezeUsed).toBe(false);
    expect(result.freezesRemaining).toBe(2);
  });

  it("resets when freezes are already exhausted", () => {
    const result = nextStreak(
      { ...base, freezesRemaining: 0 },
      "2026-03-12",
    );
    expect(result.current).toBe(1);
  });

  it("keeps the longest streak after a reset", () => {
    const result = nextStreak(base, "2026-04-01");
    expect(result.current).toBe(1);
    expect(result.longest).toBe(10);
  });

  it("handles a month boundary", () => {
    const result = nextStreak(
      { ...base, lastActiveDate: "2026-03-31" },
      "2026-04-01",
    );
    expect(result.current).toBe(6);
  });

  it("handles a leap day", () => {
    const result = nextStreak(
      { ...base, lastActiveDate: "2028-02-28" },
      "2028-02-29",
    );
    expect(result.current).toBe(6);
  });
});

describe("localDate", () => {
  it("uses the student's timezone, not the server's", () => {
    // 23:30 UTC is already the next day in Lagos (UTC+1).
    const at = new Date("2026-03-10T23:30:00Z");
    expect(localDate("Africa/Lagos", at)).toBe("2026-03-11");
    expect(localDate("UTC", at)).toBe("2026-03-10");
  });

  it("formats as YYYY-MM-DD to match the date column", () => {
    expect(localDate("Africa/Lagos", new Date("2026-01-05T12:00:00Z"))).toBe(
      "2026-01-05",
    );
  });
});

describe("streakRanOut", () => {
  const stored = { current: 6, lastActiveDate: "2026-03-10", freezesRemaining: 2 };

  it("is alive the same day and the next", () => {
    expect(streakRanOut(stored, "2026-03-10")).toBe(false);
    expect(streakRanOut(stored, "2026-03-11")).toBe(false);
  });

  it("is alive while freezes cover the missed days", () => {
    expect(streakRanOut(stored, "2026-03-13")).toBe(false);
  });

  it("has run out once the gap is longer than the freezes", () => {
    expect(streakRanOut(stored, "2026-03-14")).toBe(true);
  });

  it("never reports a streak that was already zero", () => {
    expect(streakRanOut({ ...stored, current: 0 }, "2026-04-01")).toBe(false);
  });
});

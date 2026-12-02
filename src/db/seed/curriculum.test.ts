import { describe, expect, it } from "vitest";

import { curriculum } from "./curriculum";

/**
 * Database IDs are built by joining slugs, so a duplicate slug silently
 * collides two topics into one row and merges their question banks. These
 * tests are cheap insurance against that.
 */
describe("curriculum seed", () => {
  it("has unique phase slugs", () => {
    const slugs = curriculum.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("has unique course slugs within each phase", () => {
    for (const phase of curriculum) {
      const slugs = phase.courses.map((c) => c.slug);
      expect(new Set(slugs).size, `duplicate course slug in ${phase.slug}`).toBe(
        slugs.length,
      );
    }
  });

  it("has unique topic slugs within each course", () => {
    for (const phase of curriculum) {
      for (const course of phase.courses) {
        const slugs = course.topics.map((t) => t.slug);
        expect(
          new Set(slugs).size,
          `duplicate topic slug in ${phase.slug}.${course.slug}`,
        ).toBe(slugs.length);
      }
    }
  });

  it("uses only lowercase kebab-case slugs", () => {
    const pattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
    for (const phase of curriculum) {
      expect(phase.slug).toMatch(pattern);
      for (const course of phase.courses) {
        expect(course.slug).toMatch(pattern);
        for (const topic of course.topics) {
          expect(topic.slug).toMatch(pattern);
        }
      }
    }
  });

  it("gives every topic at least three objectives to generate questions from", () => {
    for (const phase of curriculum) {
      for (const course of phase.courses) {
        for (const topic of course.topics) {
          expect(
            topic.objectives.length,
            `${phase.slug}.${course.slug}.${topic.slug} has too few objectives`,
          ).toBeGreaterThanOrEqual(3);
          for (const objective of topic.objectives) {
            expect(objective.trim().length).toBeGreaterThan(10);
          }
        }
      }
    }
  });

  it("covers all four professional exams exactly once", () => {
    const exams = curriculum.map((p) => p.exam);
    expect(exams.sort()).toEqual(
      ["final_mb", "first_mb", "second_mb", "third_mb"].sort(),
    );
  });

  it("seeds the clinical phase deepest, since Final MB is the target", () => {
    const clinical = curriculum.find((p) => p.slug === "clinical");
    expect(clinical).toBeDefined();

    const topicCount = (slug: string) =>
      curriculum
        .find((p) => p.slug === slug)!
        .courses.reduce((n, c) => n + c.topics.length, 0);

    for (const other of ["basic-sciences", "preclinical", "paraclinical"]) {
      expect(topicCount("clinical")).toBeGreaterThan(topicCount(other));
    }
  });

  it("maps every university level from 100 to 600 to exactly one phase", () => {
    const seen = curriculum.flatMap((p) => p.levels).sort((a, b) => a - b);
    expect(seen).toEqual([100, 200, 300, 400, 500, 600]);
  });

  it("keeps topic and course years inside their phase", () => {
    for (const phase of curriculum) {
      for (const course of phase.courses) {
        for (const level of course.levels ?? []) {
          expect(phase.levels, `${course.slug}`).toContain(level);
        }
        for (const topic of course.topics) {
          for (const level of topic.levels ?? []) {
            expect(phase.levels, `${course.slug}.${topic.slug}`).toContain(level);
          }
        }
      }
    }
  });

  it("gives every level from 100 to 600 its own topics", () => {
    const byLevel = new Map<number, string[]>();
    for (const phase of curriculum) {
      for (const course of phase.courses) {
        for (const topic of course.topics) {
          for (const level of topic.levels ?? course.levels ?? phase.levels) {
            byLevel.set(level, [...(byLevel.get(level) ?? []), topic.slug]);
          }
        }
      }
    }
    for (const level of [100, 200, 300, 400, 500, 600]) {
      expect(byLevel.get(level)?.length ?? 0, `${level}L`).toBeGreaterThan(0);
    }
    // The two pairs that share a phase no longer share any topic.
    for (const [a, b] of [[200, 300], [500, 600]]) {
      const shared = byLevel.get(a)!.filter((t) => byLevel.get(b)!.includes(t));
      expect(shared, `${a}L and ${b}L`).toEqual([]);
    }
  });
});

/**
 * Shape of the checked-in curriculum tree.
 *
 * Slugs are authored by hand and must be stable: database IDs are built by
 * joining them ("clinical.medicine.cardiology"), so renaming a slug orphans
 * every question, review card, and attempt beneath it. Add and deprecate
 * rather than rename.
 */

export type ExamLevel = "first_mb" | "second_mb" | "third_mb" | "final_mb";

export interface SeedTopic {
  slug: string;
  name: string;
  description?: string;
  /**
   * Levels this topic is taught at, when narrower than its phase (200L and
   * 300L split the preclinical topics). Must be within the phase's levels.
   */
  levels?: number[];
  /**
   * What she should be able to do after the topic. Question generation is
   * grounded in these, so write them the way an examiner would phrase a
   * marking scheme, not the way a textbook writes a chapter heading.
   */
  objectives: string[];
}

export interface SeedCourse {
  slug: string;
  name: string;
  shortName?: string;
  description?: string;
  /**
   * Levels every topic of this course is taught at, when narrower than its
   * phase (500L and 600L split the clinical courses). A topic's own levels
   * win over these.
   */
  levels?: number[];
  topics: SeedTopic[];
}

export interface SeedPhase {
  slug: string;
  name: string;
  exam: ExamLevel;
  /** University levels this phase spans, e.g. [500, 600]. */
  levels: number[];
  description: string;
  courses: SeedCourse[];
}

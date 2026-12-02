/**
 * The owner's saved settings for each moment, exactly as pressed Save in the
 * celebration playground. To retune a moment: change it in the playground,
 * Save, then copy the new file over the one in assets/celebrations/saved.
 */
import courseFinished from "../../../assets/celebrations/saved/course-finished.json";
import firstTime from "../../../assets/celebrations/saved/first-time.json";
import jumpPassed from "../../../assets/celebrations/saved/jump-passed.json";
import lessonComplete from "../../../assets/celebrations/saved/lesson-complete.json";
import mockPassed from "../../../assets/celebrations/saved/mock-passed.json";
import streakDaily from "../../../assets/celebrations/saved/streak-daily.json";
import streakLost from "../../../assets/celebrations/saved/streak-lost.json";
import streakMilestone from "../../../assets/celebrations/saved/streak-milestone.json";
import streakStarted from "../../../assets/celebrations/saved/streak-started.json";
import topicMastered from "../../../assets/celebrations/saved/topic-mastered.json";
import topicPassed from "../../../assets/celebrations/saved/topic-passed.json";

import type { S } from "./engine";

export const SETTINGS = {
  "streak-daily": streakDaily.settings,
  "streak-started": streakStarted.settings,
  "streak-milestone": streakMilestone.settings,
  "streak-lost": streakLost.settings,
  "lesson-complete": lessonComplete.settings,
  "topic-passed": topicPassed.settings,
  "topic-mastered": topicMastered.settings,
  "course-finished": courseFinished.settings,
  "jump-passed": jumpPassed.settings,
  "mock-passed": mockPassed.settings,
  "first-time": firstTime.settings,
} satisfies Record<string, S>;

export type MomentId = keyof typeof SETTINGS;

/** Streak lengths that get the full-screen moment. */
export const MILESTONES = [3, 7, 14, 30, 50, 100];

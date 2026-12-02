"use client";

import { useState } from "react";

import { CelebrationCard } from "@/components/celebrate/celebration-card";
import { showMoment } from "@/lib/celebrate/scenes";

const CARDS = {
  "lesson-complete": {
    cards: 8,
    exercises: 3,
    next: { label: "Lesson", detail: "Elicit and interpret the cardinal signs", button: "Start next lesson" },
  },
  "topic-passed": { score: 85, passMark: 70, next: { number: 2, name: "Systemic Enquiry" }, button: "Start Topic 2" },
  "jump-passed": {
    score: 82,
    rows: ["Topic 4: Cardiovascular Exam", "Topic 5: Respiratory Exam", "Topic 6: Abdominal Exam"],
    heading: "Internal Medicine cleared. Surgery is open.",
    button: "Go to Surgery",
  },
  "mock-passed": {
    score: 74,
    passMark: 50,
    bars: [
      { label: "Multiple choice", score: 80 },
      { label: "Theory", score: 66 },
      { label: "Practical", score: 74 },
      { label: "Viva voce", score: 45 },
    ],
  },
} as const;

export function CelebrationPreview() {
  const [card, setCard] = useState<keyof typeof CARDS | null>(null);
  const [n, setN] = useState(0);

  const overlays: [string, () => void][] = [
    ["Streak up", () => void showMoment("streak-daily", { from: 3, to: 4 })],
    ["Streak started", () => void showMoment("streak-started", {})],
    ["Streak milestone", () => void showMoment("streak-milestone", { n: 7 })],
    ["Streak lost", () => void showMoment("streak-lost", { lost: 12, best: 18 })],
    ["Topic mastered", () => void showMoment("topic-mastered", { topicName: "History Taking" })],
    ["Course finished", () => void showMoment("course-finished", { name: "Internal Medicine", topics: 12, lessons: 96, days: 41 })],
    ["First lesson", () => void showMoment("first-time", { which: "lesson" })],
    ["First case", () => void showMoment("first-time", { which: "case" })],
    ["First mock", () => void showMoment("first-time", { which: "mock" })],
    ["First upload", () => void showMoment("first-time", { which: "upload" })],
  ];

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-4 pb-28">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold">Celebrations</h1>
        {/* For the streak-up moment, which animates this chip. */}
        <span className="btn btn-secondary btn-sm btn-chip" data-cb-streak>
          <svg width="20" height="20" viewBox="0 0 256 256" fill="var(--yellow)" aria-hidden>
            <path d="M213.85,125.46l-112,120a8,8,0,0,1-13.69-7l14.66-73.33L45.19,143.49a8,8,0,0,1-3-13l112-120a8,8,0,0,1,13.69,7L153.18,90.9l57.63,21.61a8,8,0,0,1,3,12.95Z" />
          </svg>
          <span data-cb-roll>4</span>
        </span>
      </header>
      <div className="flex flex-wrap gap-2">
        {overlays.map(([label, play]) => (
          <button key={label} type="button" className="btn btn-secondary btn-sm" style={{ width: "auto" }} onClick={play}>
            {label}
          </button>
        ))}
        {(Object.keys(CARDS) as (keyof typeof CARDS)[]).map((id) => (
          <button key={id} type="button" className="btn btn-secondary btn-sm" style={{ width: "auto" }} onClick={() => { setCard(id); setN((x) => x + 1); }}>
            {id}
          </button>
        ))}
      </div>
      {card && (
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        <CelebrationCard key={n} id={card} data={CARDS[card] as any} handlers={{}} />
      )}
    </main>
  );
}

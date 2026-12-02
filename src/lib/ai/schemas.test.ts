import { describe, expect, it } from "vitest";

import {
  findQuestionDefect,
  generatedQuestionBatchSchema,
  type GeneratedQuestion,
} from "./schemas";

function question(overrides: Partial<GeneratedQuestion> = {}): GeneratedQuestion {
  return {
    stem: "A 24-year-old presents with fever and rigors after travel to a rural area. What is the most likely diagnosis?",
    options: [
      {
        label: "A",
        text: "Falciparum malaria",
        isCorrect: true,
        rationale: "Fever with rigors after rural travel in an endemic area.",
      },
      {
        label: "B",
        text: "Typhoid fever",
        isCorrect: false,
        rationale: "Typhoid gives a stepladder fever without prominent rigors.",
      },
      {
        label: "C",
        text: "Lobar pneumonia",
        isCorrect: false,
        rationale: "No respiratory symptoms or signs are described.",
      },
      {
        label: "D",
        text: "Urinary tract infection",
        isCorrect: false,
        rationale: "No urinary symptoms and no loin tenderness described.",
      },
      {
        label: "E",
        text: "Dengue fever",
        isCorrect: false,
        rationale: "Dengue is uncommon in this setting and lacks rigors.",
      },
    ],
    explanation:
      "Falciparum malaria is the commonest cause of acute febrile illness with rigors in a Nigerian adult, and must be excluded first by microscopy or rapid diagnostic test.",
    difficulty: 2,
    objectiveIndex: 0,
    ...overrides,
  };
}

describe("findQuestionDefect", () => {
  it("accepts a sound question", () => {
    expect(findQuestionDefect(question(), null, 5)).toBeNull();
  });

  it("rejects a question with no correct option", () => {
    const bad = question({
      options: question().options.map((o) => ({ ...o, isCorrect: false })),
    });
    expect(findQuestionDefect(bad, null, 5)).toMatch(/exactly 1 correct/);
  });

  it("rejects a question with two correct options", () => {
    const options = question().options;
    options[1].isCorrect = true;
    expect(findQuestionDefect(question({ options }), null, 5)).toMatch(
      /exactly 1 correct/,
    );
  });

  it("rejects duplicate option labels", () => {
    const options = question().options;
    options[1].label = "A";
    expect(findQuestionDefect(question({ options }), null, 5)).toMatch(
      /duplicate option labels/,
    );
  });

  it("rejects two options with the same text, which makes the item unanswerable", () => {
    const options = question().options;
    options[1].text = "  falciparum MALARIA ";
    expect(findQuestionDefect(question({ options }), null, 5)).toMatch(
      /identical text/,
    );
  });

  it("rejects an objectiveIndex outside the topic's objective list", () => {
    expect(findQuestionDefect(question({ objectiveIndex: 7 }), null, 5)).toMatch(
      /out of range/,
    );
  });

  it("enforces the expected label set for true/false questions", () => {
    const trueFalse = question({
      options: [
        {
          label: "True",
          text: "Chloroquine remains first-line for uncomplicated malaria in Nigeria.",
          isCorrect: false,
          rationale: "Artemisinin-based combination therapy replaced it.",
        },
        {
          label: "False",
          text: "Artemisinin-based combination therapy is first-line.",
          isCorrect: true,
          rationale: "This matches current national treatment policy.",
        },
      ],
    });

    expect(findQuestionDefect(trueFalse, ["True", "False"], 5)).toBeNull();
    expect(findQuestionDefect(question(), ["True", "False"], 5)).toMatch(
      /expected labels/,
    );
  });
});

describe("generatedQuestionBatchSchema", () => {
  it("rejects an explanation too short to teach anything", () => {
    const result = generatedQuestionBatchSchema.safeParse({
      questions: [question({ explanation: "Because it is." })],
    });
    expect(result.success).toBe(false);
  });

  it("rejects an option with no rationale", () => {
    const options = question().options;
    options[2].rationale = "no";
    const result = generatedQuestionBatchSchema.safeParse({
      questions: [question({ options })],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a difficulty outside 1 to 5", () => {
    const result = generatedQuestionBatchSchema.safeParse({
      questions: [question({ difficulty: 9 })],
    });
    expect(result.success).toBe(false);
  });

  it("accepts a well-formed batch", () => {
    const result = generatedQuestionBatchSchema.safeParse({
      questions: [question(), question({ objectiveIndex: 2 })],
    });
    expect(result.success).toBe(true);
  });
});

import type { LearnerSafeProblemMedia } from "./problem-media";
import type { PackId, PublicPackId } from "./completed-practice-episode";

export type PracticeHintLevel = "focus" | "strategy" | "next-step";

export type LearnerSafeFocusHintDescriptor = Readonly<{
  hintId: string;
  level: "focus";
}>;

export type LearnerSafeStrategyHintDescriptor = Readonly<{
  hintId: string;
  level: "strategy";
}>;

export type LearnerSafeNextStepHintDescriptor = Readonly<{
  hintId: string;
  level: "next-step";
}>;

export type LearnerSafeHintDescriptor =
  | LearnerSafeFocusHintDescriptor
  | LearnerSafeStrategyHintDescriptor
  | LearnerSafeNextStepHintDescriptor;

export type LearnerSafeSolutionDescriptor = Readonly<{
  solutionId: string;
}>;

export type LearnerSafeReasoningCheckpointDescriptor = Readonly<{
  checkpointId: string;
}>;

export type LearnerSafePracticeReading = Readonly<{
  author: string;
  title: string;
  edition: string;
  url: string;
  format: string;
  text: string;
}>;

export type LearnerSafePracticeProblem = Readonly<{
  problemId: string;
  title: string;
  statement: string;
  reading?: LearnerSafePracticeReading;
  media?: LearnerSafeProblemMedia;
  response:
    | Readonly<{ kind: "short-numeric" }>
    | Readonly<{
        kind: "multiple-choice-set";
        instruction?: string;
        options: readonly Readonly<{ id: string; label: string }>[];
      }>;
  hints:
    | readonly [
        LearnerSafeFocusHintDescriptor,
        LearnerSafeStrategyHintDescriptor,
      ]
    | readonly [
        LearnerSafeFocusHintDescriptor,
        LearnerSafeStrategyHintDescriptor,
        LearnerSafeNextStepHintDescriptor,
      ];
  solution: LearnerSafeSolutionDescriptor;
  reasoningCheckpoint?: LearnerSafeReasoningCheckpointDescriptor;
}>;

export type PackProblems = readonly [
  LearnerSafePracticeProblem,
  LearnerSafePracticeProblem,
  LearnerSafePracticeProblem,
];
export type PracticePackProblems = Readonly<
  Record<PublicPackId, PackProblems> & Partial<Record<PackId, PackProblems>>
>;

export type RevealedPracticeHint = Readonly<{
  hintId: string;
  level: PracticeHintLevel;
  text: string;
}>;

export type RevealedPracticeSolution = Readonly<{
  solutionId: string;
  text: string;
  learning?: Readonly<{
    topic: string;
    method: string;
    prerequisites: string;
  }>;
}>;

export type RevealedReasoningCheckpoint = Readonly<{
  checkpointId: string;
  heading: string;
  question: string;
  options: readonly Readonly<{ id: "A" | "B" | "C"; text: string }>[];
}>;

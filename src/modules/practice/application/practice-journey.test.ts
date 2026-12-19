import { describe, expect, it } from "vitest";
import {
  calculatePracticeJourneyFinish,
  calculatePracticeTaskAwards,
  getNextPracticeJourneyBadge,
  getNextPracticeJourneyLevel,
  getNextPracticeJourneyMilestone,
  getPracticeJourneyBadges,
  getPracticeJourneyLevel,
  getPracticeJourneyLevelProgress,
  getPracticeJourneyMilestones,
  getPracticeJourneyRewardDelta,
} from "./practice-journey";
import type { CompletedPracticeEpisodeFactsV1 } from "./completed-practice-episode";

function episode(
  ...problems: readonly Partial<
    CompletedPracticeEpisodeFactsV1["problems"][number]
  >[]
): CompletedPracticeEpisodeFactsV1 {
  return {
    version: 1,
    problems: problems.map((problem, index) => ({
      problemId: `problem-${index}`,
      outcome: "no-valid-submissions",
      skipped: false,
      validSubmissionCount: 0,
      hintLevelsExposed: [],
      solutionExposed: false,
      checkpoint: null,
      ...problem,
    })),
  };
}

function finish(
  facts: CompletedPracticeEpisodeFactsV1,
  previousTotalXp: number,
) {
  const awards = calculatePracticeTaskAwards(facts, new Map());
  return calculatePracticeJourneyFinish(
    awards.reduce((total, award) => total + award.xp, 0),
    previousTotalXp,
  );
}

describe("Practice Journey XP", () => {
  it.each([
    [
      "correct without hints",
      { outcome: "eventually-correct", validSubmissionCount: 1 },
      10,
    ],
    [
      "correct with hints",
      {
        outcome: "eventually-correct",
        validSubmissionCount: 2,
        hintLevelsExposed: ["focus", "strategy"],
      },
      5,
    ],
    [
      "incorrect attempts",
      { outcome: "incorrect-only", validSubmissionCount: 3 },
      0,
    ],
    [
      "correct on a retry",
      { outcome: "eventually-correct", validSubmissionCount: 4 },
      10,
    ],
    [
      "valid attempt then Skip",
      { outcome: "incorrect-only", validSubmissionCount: 1, skipped: true },
      0,
    ],
    ["revealed full solution", { solutionExposed: true }, 0],
    [
      "correct after revealing the full solution",
      {
        outcome: "eventually-correct",
        validSubmissionCount: 1,
        solutionExposed: true,
      },
      0,
    ],
    ["no valid submission", {}, 0],
  ] as const)(
    "awards XP for %s according to the final outcome",
    (_label, problem, reward) => {
      expect(finish(episode(problem), 0).earnedXp).toBe(reward);
    },
  );

  it("limits repeat XP to an improvement over the previous reward", () => {
    const facts = episode(
      { outcome: "eventually-correct", validSubmissionCount: 20 },
      {
        outcome: "eventually-correct",
        validSubmissionCount: 2,
        hintLevelsExposed: ["focus"],
      },
      { outcome: "eventually-correct", validSubmissionCount: 1 },
    );
    expect(
      calculatePracticeTaskAwards(
        facts,
        new Map([
          ["problem-0", 5],
          ["problem-1", 5],
          ["problem-2", 10],
        ]),
      ),
    ).toEqual([{ problemId: "problem-0", xp: 5 }]);
  });

  it("treats support facts as unrelated and checkpoint as non-bonus", () => {
    const before = episode({
      outcome: "eventually-correct",
      validSubmissionCount: 1,
    });
    const withCheckpointAndSupport = episode({
      outcome: "eventually-correct",
      validSubmissionCount: 1,
      checkpoint: { checkpointId: "checkpoint", outcome: "incorrect" },
    }) as CompletedPracticeEpisodeFactsV1 & {
      knowledgeSupport: { diagnosticOutcome: "incorrect"; lessonOpened: true };
    };
    withCheckpointAndSupport.knowledgeSupport = {
      diagnosticOutcome: "incorrect",
      lessonOpened: true,
    };
    expect(finish(before, 0).earnedXp).toBe(10);
    expect(finish(withCheckpointAndSupport, 0).earnedXp).toBe(10);
  });

  it.each([
    [0, 10, "Первый шаг"],
    [40, 50, "50 XP практики"],
    [90, 100, "100 XP практики"],
  ] as const)(
    "detects the %s → %s milestone crossing once",
    (prior, total, label) => {
      const result = finish(
        episode({ outcome: "eventually-correct", validSubmissionCount: 1 }),
        prior,
      );
      expect(result).toEqual({
        earnedXp: 10,
        totalXp: total,
        newlyReachedMilestone: label,
      });
      expect(
        finish(
          episode({ outcome: "eventually-correct", validSubmissionCount: 1 }),
          total,
        ).newlyReachedMilestone,
      ).toBeNull();
    },
  );

  it("keeps cumulative XP growing without inventing a legacy milestone after 100", () => {
    expect(
      finish(
        episode({ outcome: "eventually-correct", validSubmissionCount: 1 }),
        100,
      ),
    ).toEqual({
      earnedXp: 10,
      totalXp: 110,
      newlyReachedMilestone: null,
    });
    expect(getNextPracticeJourneyMilestone(100)).toBeNull();
    expect(
      getPracticeJourneyMilestones(110).map(({ reached }) => reached),
    ).toEqual([true, true, true]);
  });
});

describe("Practice Journey v1 projections", () => {
  it.each([
    [0, 1, "Старт"],
    [29, 1, "Старт"],
    [30, 2, "В движении"],
    [79, 2, "В движении"],
    [80, 3, "В ритме"],
    [150, 4, "Набираю ход"],
    [250, 5, "Держу темп"],
    [400, 6, "Длинная дистанция"],
    [999, 6, "Длинная дистанция"],
  ] as const)("maps %s XP to level %s", (xp, level, label) => {
    expect(getPracticeJourneyLevel(xp)).toMatchObject({ level, label });
  });

  it("derives progress to the next level without persistence", () => {
    expect(getPracticeJourneyLevelProgress(50)).toEqual({
      current: { level: 2, threshold: 30, label: "В движении" },
      next: { level: 3, threshold: 80, label: "В ритме" },
      xpToNext: 30,
      progressValue: 20,
      progressMax: 50,
      progressPercent: 40,
    });
    expect(getNextPracticeJourneyLevel(400)).toBeNull();
    expect(getPracticeJourneyLevelProgress(430).progressPercent).toBe(100);
  });

  it("derives badge collection and the next badge from total XP", () => {
    expect(
      getPracticeJourneyBadges(100).map(({ label, reached }) => [
        label,
        reached,
      ]),
    ).toEqual([
      ["Первый шаг", true],
      ["Начал разгон", true],
      ["Первая сотня", true],
      ["Стабильный темп", false],
      ["Большой путь", false],
    ]);
    expect(getNextPracticeJourneyBadge(100)).toEqual({
      threshold: 200,
      label: "Стабильный темп",
    });
    expect(getNextPracticeJourneyBadge(400)).toBeNull();
  });

  it("derives level and badge crossings from immutable Finish totals", () => {
    expect(getPracticeJourneyRewardDelta(70, 100)).toEqual({
      newLevel: { level: 3, threshold: 80, label: "В ритме" },
      newBadges: [{ threshold: 100, label: "Первая сотня" }],
    });
    expect(getPracticeJourneyRewardDelta(100, 110)).toEqual({
      newLevel: null,
      newBadges: [],
    });
  });

  it("treats v1 rewards as projections instead of changing XP rules", () => {
    const result = finish(
      episode(
        { outcome: "eventually-correct", validSubmissionCount: 3 },
        { solutionExposed: true },
        { skipped: true },
      ),
      70,
    );
    expect(result.earnedXp).toBe(10);
    expect(result.totalXp).toBe(80);
    expect(getPracticeJourneyRewardDelta(70, result.totalXp).newLevel).toEqual({
      level: 3,
      threshold: 80,
      label: "В ритме",
    });
  });
});

import { describe, expect, it } from "vitest";
import { composeRussianPracticePlan } from "./russian-practice-planner";
import type { CompletedPracticeProblemFact } from "./completed-practice-episode";
import { RUSSIAN_BANK } from "../domain/practice-course";

export function fact(
  problemId: string,
  correct: boolean,
): CompletedPracticeProblemFact {
  return {
    problemId,
    outcome: correct ? "eventually-correct" : "incorrect-only",
    skipped: false,
    validSubmissionCount: 1,
    hintLevelsExposed: [],
    solutionExposed: false,
    checkpoint: null,
  };
}

describe("Russian Practice plan", () => {
  it("begins with three entry items from distinct skills and alternates reinforcement with breadth", () => {
    expect(composeRussianPracticePlan([], 0).problemIds).toEqual([
      "ru5-01",
      "ru5-06",
      "ru5-11",
    ]);
    const history = [[fact("ru5-01", false)]];
    expect(composeRussianPracticePlan(history, 1).problemIds[0]).toBe("ru5-02");
    expect(composeRussianPracticePlan(history, 2).problemIds[0]).toBe("ru5-11");
  });

  it("can reach the whole bank through its real selector", () => {
    const seen = new Set<string>();
    const episodes: CompletedPracticeProblemFact[][] = [];
    for (let finishes = 0; finishes < 30; finishes++) {
      const { problemIds } = composeRussianPracticePlan(episodes, finishes);
      expect(
        new Set(
          problemIds.map(
            (id) => RUSSIAN_BANK.find((item) => item.id === id)?.skill,
          ),
        ).size,
      ).toBe(3);
      problemIds.forEach((id) => seen.add(id));
      episodes.unshift(problemIds.map((id) => fact(id, true)));
    }
    expect(seen).toEqual(new Set(RUSSIAN_BANK.map(({ id }) => id)));
  });
});

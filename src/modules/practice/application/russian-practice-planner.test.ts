import { describe, expect, it } from "vitest";
import { LITERATURE_BANK } from "../domain/literature-bank";
import {
  composeRussianPracticePlan,
  composeCoursePracticePlan,
} from "./russian-practice-planner";
import type { CompletedPracticeProblemFact } from "./completed-practice-episode";
import {
  RUSSIAN_BANK,
  RUSSIAN_REHEARSAL_BANK,
  INFORMATICS_BANK,
  INFORMATICS_BASE_BANK,
  readCoursePracticePlan,
  readRussianPracticePlan,
} from "../domain/practice-course";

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
    expect(composeRussianPracticePlan(history, 1).problemIds).toEqual([
      "ru5-02",
      "ru5-06",
      "ru5-11",
    ]);
    expect(composeRussianPracticePlan(history, 2).problemIds).toEqual([
      "ru5-11",
      "ru5-16",
      "ru5-21",
    ]);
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

  it("reaches local rehearsal items while keeping the starter and saved V3 plans", () => {
    const seen = new Set<string>();
    const episodes: CompletedPracticeProblemFact[][] = [];
    const bank = new Map(RUSSIAN_REHEARSAL_BANK.map((item) => [item.id, item]));
    const newIds = RUSSIAN_REHEARSAL_BANK.slice(RUSSIAN_BANK.length).map(
      ({ id }) => id,
    );
    for (let finishes = 0; finishes < 30; finishes++) {
      const plan = composeCoursePracticePlan(
        "russian",
        episodes,
        finishes,
        undefined,
        true,
      );
      expect(readCoursePracticePlan(plan)).toEqual(plan);
      if (finishes === 0)
        expect(plan).toEqual(composeRussianPracticePlan([], 0));
      expect(
        new Set(plan.problemIds.map((id) => bank.get(id)?.skill)).size,
      ).toBe(3);
      expect(
        composeCoursePracticePlan(
          "russian",
          episodes,
          finishes,
        ).problemIds.some((id) => newIds.some((newId) => newId === id)),
      ).toBe(false);
      plan.problemIds.forEach((id) => seen.add(id));
      episodes.unshift(plan.problemIds.map((id) => fact(id, true)));
    }
    expect(seen).toEqual(new Set(bank.keys()));
  });
});

describe("Informatics Practice plan", () => {
  it("reads exactly the admitted V4 contract and keeps V3 strict", () => {
    const plan = composeCoursePracticePlan("informatics", [], 0);
    expect(plan).toEqual({
      version: 4,
      grade: 5,
      subject: "informatics",
      policy: 1,
      problemIds: ["inf5-01", "inf5-07", "inf5-13"],
    });
    expect(readCoursePracticePlan(plan)).toEqual(plan);
    expect(readRussianPracticePlan(plan)).toBeNull();
    for (const changed of [
      { version: 3 },
      { version: 5 },
      { subject: "russian" },
      { grade: 6 },
      { policy: 2 },
      { unknown: 1 },
      { problemIds: ["inf5-01", "inf5-01", "inf5-03"] },
      { problemIds: ["inf5-01", "ru5-02", "inf5-03"] },
      { problemIds: ["inf5-01", "inf5-02", "inf5-151"] },
      { problemIds: ["inf5-01", "inf5-02"] },
    ])
      expect(readCoursePracticePlan({ ...plan, ...changed })).toBeNull();
  });
  it("reinforces an attempted skill with a different item and reaches all 30 approved tasks", () => {
    const attempted = [[fact("inf5-07", false)]];
    expect(
      composeCoursePracticePlan("informatics", attempted, 1).problemIds[0],
    ).toBe("inf5-08");
    const mixed = [[fact("ru5-01", false), ...attempted[0]]];
    expect(composeCoursePracticePlan("informatics", mixed, 1)).toEqual(
      composeCoursePracticePlan("informatics", attempted, 1),
    );
    const episodes: CompletedPracticeProblemFact[][] = [];
    const seen = new Set<string>();
    for (let finishes = 0; finishes < 50; finishes++) {
      const plan = composeCoursePracticePlan("informatics", episodes, finishes);
      expect(readCoursePracticePlan(plan)).toEqual(plan);
      expect(
        new Set(
          plan.problemIds.map(
            (id) => INFORMATICS_BANK.find((item) => item.id === id)?.skill,
          ),
        ).size,
      ).toBe(3);
      plan.problemIds.forEach((id) => seen.add(id));
      episodes.unshift(plan.problemIds.map((id) => fact(id, true)));
    }
    expect(seen).toEqual(new Set(INFORMATICS_BASE_BANK.map((item) => item.id)));
  });
});

describe("Informatics transfer selection", () => {
  const transfer = { possiblySeenTargetIds: [] };
  const executorSuccess = fact("inf5-07", true);
  const dataSuccess = fact("inf5-04", true);

  it("preserves the beginner plan and brings the reverse executor forward in session two", () => {
    const first = composeCoursePracticePlan("informatics", [], 0, transfer);
    expect(first.problemIds).toEqual(["inf5-01", "inf5-07", "inf5-13"]);
    const history = [first.problemIds.map((id) => fact(id, true))];
    expect(
      composeCoursePracticePlan("informatics", history, 1).problemIds,
    ).toEqual(["inf5-09", "inf5-16", "inf5-22"]);
    expect(
      composeCoursePracticePlan("informatics", history, 1, transfer).problemIds,
    ).toEqual(["inf5-08", "inf5-16", "inf5-22"]);
  });

  it.each([
    fact("inf5-07", false),
    {
      ...executorSuccess,
      skipped: true,
      outcome: "no-valid-submissions",
      validSubmissionCount: 0,
    },
    { ...executorSuccess, hintLevelsExposed: ["focus"] },
    { ...executorSuccess, validSubmissionCount: 2 },
    { ...executorSuccess, solutionExposed: true },
  ] satisfies CompletedPracticeProblemFact[])(
    "keeps ordinary selection without a qualifying prerequisite ($outcome, $validSubmissionCount submissions, $hintLevelsExposed hints, solution $solutionExposed)",
    (attempt) => {
      const history = [[attempt]];
      expect(
        composeCoursePracticePlan("informatics", history, 1, transfer),
      ).toEqual(composeCoursePracticePlan("informatics", history, 1));
    },
  );

  it("keeps ordinary selection when the target was seen or the relevant skill is missing", () => {
    for (const [history, finishes, options] of [
      [[[executorSuccess, fact("inf5-08", false)]], 1, transfer],
      [[[executorSuccess]], 1, { possiblySeenTargetIds: ["inf5-08"] }],
      [[[executorSuccess]], 3, transfer],
    ] as const) {
      const ordinary = composeCoursePracticePlan(
        "informatics",
        history,
        finishes,
      );
      expect(
        composeCoursePracticePlan("informatics", history, finishes, options),
      ).toEqual(ordinary);
    }
  });

  it("offers each Data and Sequence transfer in the same slot of a V4 plan", () => {
    const first = composeCoursePracticePlan(
      "informatics",
      [[dataSuccess]],
      5,
      transfer,
    );
    expect(first.problemIds).toEqual(["inf5-31", "inf5-07", "inf5-13"]);
    expect(readCoursePracticePlan(first)).toEqual(first);
    const history = [[fact("inf5-31", true)], [dataSuccess]];
    const second = composeCoursePracticePlan(
      "informatics",
      history,
      8,
      transfer,
    );
    const ordinary = composeCoursePracticePlan("informatics", history, 8);
    expect(second.problemIds).toEqual([
      ...ordinary.problemIds.slice(0, 2),
      "inf5-32",
    ]);
    expect(readCoursePracticePlan(second)).toEqual(second);
  });

  it("gives executor transfer priority, including when it already occupies its slot", () => {
    const history = [[executorSuccess, dataSuccess]];
    const preferred = composeCoursePracticePlan(
      "informatics",
      history,
      5,
      transfer,
    );
    expect(preferred.problemIds).toEqual(["inf5-06", "inf5-08", "inf5-13"]);
    const executorAlternatives = ["inf5-09", "inf5-10", "inf5-11", "inf5-12"];
    const moreHistory = [
      ...history,
      ...executorAlternatives.map((id) => [fact(id, true)]),
    ];
    const ordinary = composeCoursePracticePlan("informatics", moreHistory, 5);
    expect(ordinary.problemIds).toEqual(preferred.problemIds);
    expect(
      composeCoursePracticePlan("informatics", moreHistory, 5, transfer),
    ).toEqual(ordinary);
    expect(
      new Set(
        preferred.problemIds.map(
          (id) => INFORMATICS_BANK.find((item) => item.id === id)?.skill,
        ),
      ).size,
    ).toBe(3);
  });

  it("preserves pinned Russian and Literature selections even with transfer evidence", () => {
    const history = [[executorSuccess, dataSuccess]];
    expect(
      composeCoursePracticePlan("russian", history, 0, transfer).problemIds,
    ).toEqual(["ru5-01", "ru5-06", "ru5-11"]);
    expect(
      composeCoursePracticePlan("literature", history, 0, transfer).problemIds,
    ).toEqual(["lit5-04", "lit5-16", "lit5-01"]);
  });
});

describe("Literature Practice plan", () => {
  it("reads only the strict V5 envelope and keeps the approved cold start", () => {
    const plan = composeCoursePracticePlan("literature", [], 0);
    expect(plan).toEqual({
      version: 5,
      grade: 5,
      subject: "literature",
      policy: 1,
      problemIds: ["lit5-04", "lit5-16", "lit5-01"],
    });
    expect(readCoursePracticePlan(plan)).toEqual(plan);
    for (const changed of [
      { version: 4 },
      { version: 6 },
      { subject: "informatics" },
      { grade: 6 },
      { policy: 2 },
      { extra: true },
      { problemIds: ["lit5-04", "lit5-16", "ru5-01"] },
      { problemIds: ["lit5-04", "lit5-16", "lit5-16"] },
      { problemIds: ["lit5-04", , "lit5-01"] },
      { problemIds: ["lit5-04", "lit5-16"] },
    ]) {
      expect(readCoursePracticePlan({ ...plan, ...changed })).toBeNull();
    }
  });

  it("reinforces with another work, alternates breadth and reaches every item", () => {
    const attempted = [[fact("lit5-25", false)]];
    expect(
      composeCoursePracticePlan("literature", attempted, 1).problemIds[0],
    ).toBe("lit5-03");
    expect(
      composeCoursePracticePlan("literature", attempted, 2).problemIds[0],
    ).not.toBe("lit5-03");
    expect(
      composeCoursePracticePlan(
        "literature",
        [[fact("inf5-01", false), ...attempted[0]]],
        1,
      ),
    ).toEqual(composeCoursePracticePlan("literature", attempted, 1));

    for (const correct of [true, false]) {
      const seen = new Set<string>();
      const history: CompletedPracticeProblemFact[][] = [];
      for (let finishes = 0; finishes < 50; finishes++) {
        const plan = composeCoursePracticePlan("literature", history, finishes);
        const items = plan.problemIds.map((id) =>
          LITERATURE_BANK.find((item) => item.id === id)!,
        );
        expect(new Set(items.map((item) => item.skill)).size).toBe(3);
        expect(new Set(items.map((item) => item.workId)).size).toBe(3);
        plan.problemIds.forEach((id) => seen.add(id));
        history.unshift(plan.problemIds.map((id) => fact(id, correct)));
      }
      expect(seen).toEqual(
        new Set(
          LITERATURE_BANK.slice(0, 30)
            .map((item) => item.id)
            .filter(
              (id) =>
                id !== "lit5-18" ||
                !LITERATURE_BANK.some(
                  (item: { id: string }) => item.id === "lit5-101",
                ),
            ),
        ),
      );
    }
  });
});

import { describe, expect, it } from "vitest";
import {
  ADAPTIVE_CONTENT,
  ADAPTIVE_CONTENT_RELATIONSHIPS,
  type AdaptiveContentProblemId,
} from "../domain/adaptive-content";
import { composeAdaptiveCorePlan } from "./adaptive-core-planner";
import {
  validateCorePracticePlan,
  type CompletedPracticeProblemFact,
} from "./completed-practice-episode";
import {
  BROTHERS_REASONING_CHECKPOINT_ID,
  SOCK_REASONING_CHECKPOINT_ID,
} from "./reasoning-checkpoint";

const bankIds = Object.keys(ADAPTIVE_CONTENT) as AdaptiveContentProblemId[];
const skills = Object.fromEntries(
  Object.entries(ADAPTIVE_CONTENT).map(([id, entry]) => [id, entry.primary]),
);

function fact(
  problemId: string,
  overrides: Partial<Omit<CompletedPracticeProblemFact, "problemId">> = {},
): CompletedPracticeProblemFact {
  return {
    problemId,
    outcome: "no-valid-submissions",
    skipped: false,
    validSubmissionCount: 0,
    hintLevelsExposed: [],
    solutionExposed: false,
    checkpoint: null,
    ...overrides,
  };
}

function correct(
  id: string,
  overrides: Parameters<typeof fact>[1] = {},
): CompletedPracticeProblemFact {
  return fact(id, {
    outcome: "eventually-correct",
    validSubmissionCount: 1,
    ...overrides,
  });
}

function incorrect(id: string): CompletedPracticeProblemFact {
  return fact(id, { outcome: "incorrect-only", validSubmissionCount: 1 });
}

const seats = "coinciding-seats";
const multiples = "multiples-prefix-count";
const socks = "guaranteed-sock-pair";
const parrots = "parrots-guaranteed-colors";
const brothers = "brothers-ages-products";
const pie = "eighteen-piece-pie-cuts";
const table = "table-impossible-sums";

describe("adaptive core focus", () => {
  it("prioritizes unfinished work over hinted success and transfer in mixed history", () => {
    const episodes = [
      [correct(socks), correct(table, { hintLevelsExposed: ["focus"] })],
      [incorrect(seats), incorrect(table)],
    ];
    const plan = composeAdaptiveCorePlan(3, episodes, 0);
    expect(plan.problemIds[0]).toBe(multiples);
    expect(new Set(plan.problemIds.map((id) => skills[id])).size).toBe(3);
  });

  it.each([
    {
      reason: "an incorrect checkpoint",
      observed: correct(socks, {
        checkpoint: {
          checkpointId: SOCK_REASONING_CHECKPOINT_ID,
          outcome: "incorrect",
        },
      }),
    },
    {
      reason: "an exposed solution",
      observed: correct(socks, {
        hintLevelsExposed: ["focus", "strategy", "next-step"],
        solutionExposed: true,
      }),
    },
  ])("reinforces after $reason before acting on hints", ({ observed }) => {
    const plan = composeAdaptiveCorePlan(
      3,
      [[correct(seats, { hintLevelsExposed: ["focus"] }), observed]],
      10,
    );
    expect(plan.problemIds[0]).not.toBe(socks);
    expect(skills[plan.problemIds[0]]).toBe(skills[socks]);
  });

  it("gives hints precedence over transfer without creating a second focus", () => {
    const episodes = [
      [correct(socks), correct(table, { hintLevelsExposed: ["focus"] })],
    ];
    const plan = composeAdaptiveCorePlan(3, episodes, 0);
    expect(plan.problemIds[0]).toBe(brothers);
    expect(plan.problemIds).not.toContain(parrots);
  });

  it("preserves actionable evidence when a later episode records a skip or no valid answer", () => {
    const skipped = { ...incorrect(seats), skipped: true };
    const hintWithoutResponse = fact(seats, { hintLevelsExposed: ["focus"] });
    for (const neutral of [skipped, hintWithoutResponse]) {
      expect(composeAdaptiveCorePlan(3, [[neutral]], 0)).toEqual(
        composeAdaptiveCorePlan(3, [[fact(seats)]], 0),
      );
      expect(
        composeAdaptiveCorePlan(3, [[neutral], [incorrect(seats)]], 0)
          .problemIds[0],
      ).toBe(multiples);
    }
  });

  it("lets the latest valid answer replace unresolved evidence for that problem", () => {
    const latest = [correct(seats, { validSubmissionCount: 2 })];
    expect(composeAdaptiveCorePlan(3, [latest, [incorrect(seats)]], 0)).toEqual(
      composeAdaptiveCorePlan(3, [latest, [fact(seats)]], 0),
    );
  });

  it("uses the open order for equally recent sources at the same priority", () => {
    expect(
      composeAdaptiveCorePlan(3, [[incorrect(table), incorrect(seats)]], 0)
        .problemIds[0],
    ).toBe(brothers);
    expect(
      composeAdaptiveCorePlan(3, [[incorrect(seats), incorrect(table)]], 0)
        .problemIds[0],
    ).toBe(multiples);
  });

  it("prefers a fresh same-skill problem while the exact reinforcement target is recent", () => {
    const freshSource = [incorrect(seats)];
    const previous = [fact(multiples)];
    const otherExposure = [fact(socks)];
    const extraExposure = [fact(table)];
    const cooled = composeAdaptiveCorePlan(
      5,
      [freshSource, otherExposure, previous],
      0,
    );
    expect(cooled.problemIds[0]).not.toBe(seats);
    expect(skills[cooled.problemIds[0]]).toBe(skills[seats]);
    expect(cooled.problemIds).not.toContain(multiples);

    const older = composeAdaptiveCorePlan(
      5,
      [freshSource, otherExposure, extraExposure, previous],
      0,
    );
    expect(older.problemIds[0]).toBe(multiples);
  });

  it("accepts a correct checkpoint for exactly the skill the checkpoint assesses", () => {
    const sockCheckpoint = correct(socks, {
      checkpoint: {
        checkpointId: SOCK_REASONING_CHECKPOINT_ID,
        outcome: "correct",
      },
      validSubmissionCount: 2,
    });
    const ageCheckpoint = correct(brothers, {
      checkpoint: {
        checkpointId: BROTHERS_REASONING_CHECKPOINT_ID,
        outcome: "correct",
      },
    });
    expect(
      composeAdaptiveCorePlan(3, [[sockCheckpoint]], 0).problemIds[0],
    ).toBe(parrots);
    expect(
      composeAdaptiveCorePlan(
        3,
        [[{ ...sockCheckpoint, hintLevelsExposed: ["focus"] }]],
        0,
      ).problemIds[0],
    ).toBe(table);
    const exposures = [[fact(brothers)], [fact(brothers)]];
    expect(
      composeAdaptiveCorePlan(3, [[ageCheckpoint], [correct(brothers)]], 0),
    ).toEqual(composeAdaptiveCorePlan(3, exposures, 0));
    expect(
      composeAdaptiveCorePlan(3, [[correct(brothers)]], 0).problemIds[0],
    ).toBe(pie);
    expect(
      composeAdaptiveCorePlan(
        3,
        [[correct(brothers, { validSubmissionCount: 2 })]],
        0,
      ).problemIds[0],
    ).not.toBe(pie);
  });

  it("retires a transfer after the target was attempted and permits it after new source evidence", () => {
    const source = [
      correct(socks, {
        checkpoint: {
          checkpointId: SOCK_REASONING_CHECKPOINT_ID,
          outcome: "correct",
        },
      }),
      fact(table),
    ];
    const target = [correct(parrots, { validSubmissionCount: 2 })];
    expect(
      composeAdaptiveCorePlan(3, [target, source], 2).problemIds[0],
    ).not.toBe(parrots);
    expect(composeAdaptiveCorePlan(3, [source, target], 3).problemIds[0]).toBe(
      parrots,
    );
  });

  it.each([3, 5, 10] as const)(
    "reaches every skill and task for repeated one-task finishes at length %i",
    (length) => {
      const opened = new Set<string>();
      const episodes: CompletedPracticeProblemFact[][] = [];
      for (let count = 0; count < 2 * bankIds.length; count++) {
        const first = composeAdaptiveCorePlan(length, episodes, count)
          .problemIds[0];
        opened.add(first);
        episodes.unshift([incorrect(first)]);
        episodes.splice(50);
      }
      expect(opened).toEqual(new Set(bankIds));
    },
  );

  it("chooses a fresh reviewed transfer before a recently seen one", () => {
    const episodes = [
      [
        correct(socks, {
          checkpoint: {
            checkpointId: SOCK_REASONING_CHECKPOINT_ID,
            outcome: "correct",
          },
        }),
        correct(brothers),
      ],
      [fact(parrots, { skipped: true })],
    ];
    expect(composeAdaptiveCorePlan(3, episodes, 0).problemIds[0]).toBe(pie);
    expect(
      composeAdaptiveCorePlan(3, [[episodes[0][0]], episodes[1]], 0)
        .problemIds[0],
    ).toBe(parrots);
  });

  it.each(ADAPTIVE_CONTENT_RELATIONSHIPS)(
    "uses the reviewed $kind edge from $from to $to",
    ({ from, to, kind }) => {
      const source = kind === "reinforcement" ? incorrect(from) : correct(from);
      expect(composeAdaptiveCorePlan(3, [[source]], 0).problemIds[0]).toBe(to);
    },
  );

  it("accepts observations of any mapped problem as reinforcement sources", () => {
    for (const id of bankIds) {
      const target = composeAdaptiveCorePlan(3, [[incorrect(id)]], 0)
        .problemIds[0];
      const edge = ADAPTIVE_CONTENT_RELATIONSHIPS.find(
        (relationship) =>
          relationship.kind === "reinforcement" && relationship.from === id,
      );
      expect(target).not.toBe(id);
      expect(skills[target]).toBe(skills[edge?.to ?? id]);
    }
  });
});

describe("adaptive core breadth", () => {
  it("introduces every primary skill before interleaving repeats in a cold ten-task plan", () => {
    for (let count = 0; count < bankIds.length; count += 1) {
      const { problemIds } = composeAdaptiveCorePlan(10, [], count);
      const order = problemIds.map((id) => skills[id]);

      expect(problemIds[0]).toBe(bankIds[count]);
      expect(new Set(order.slice(0, 7)).size).toBe(7);
      expect(order.slice(1).every((skill, i) => skill !== order[i])).toBe(true);
    }
  });

  it("keeps the reviewed focus first, fills breadth, and interleaves fresh repeats in a mixed ten-task plan", () => {
    const episodes = [
      [incorrect(table), correct(socks), fact(seats)],
      [fact("pages-without-digit-one"), fact("cutout-area-ratio")],
      [fact("boastful-fisherman-streak"), fact("five-fridays-calendar")],
      [fact("domino-placements")],
    ];
    const plan = composeAdaptiveCorePlan(10, episodes, 0);
    const order = plan.problemIds.map((id) => skills[id]);
    const exposedIds = episodes.flat().map(({ problemId }) => problemId);

    expect(plan).toEqual(composeAdaptiveCorePlan(10, episodes, 0));
    expect(plan.problemIds.slice(0, 2)).toEqual([
      brothers,
      "granddaughters-first",
    ]);
    expect(validateCorePracticePlan(plan)).toEqual(plan);
    expect(new Set(order.slice(0, 7)).size).toBe(7);
    expect(order.slice(1).every((skill, i) => skill !== order[i])).toBe(true);
    expect(plan.problemIds.every((id) => !exposedIds.includes(id))).toBe(true);
  });

  it.each([
    [3, 3],
    [5, 5],
    [10, 7],
  ] as const)(
    "rotates through the full cold bank for length %i while requiring %i primary skills",
    (length, minimum) => {
      const seen = new Set<string>();
      for (let count = 0; count < bankIds.length; count += 1) {
        const plan = composeAdaptiveCorePlan(length, [], count);
        expect(plan.version).toBe(2);
        expect(plan.problemIds).toHaveLength(length);
        expect(validateCorePracticePlan(plan)).toEqual(plan);
        expect(
          new Set(plan.problemIds.map((id) => skills[id])).size,
        ).toBeGreaterThanOrEqual(minimum);
        plan.problemIds.forEach((id) => seen.add(id));
      }
      expect(seen).toEqual(new Set(bankIds));
      expect(composeAdaptiveCorePlan(length, [], 0)).not.toEqual(
        composeAdaptiveCorePlan(length, [], 1),
      );
    },
  );

  it.each([
    [3, 3],
    [5, 5],
    [10, 7],
  ] as const)(
    "balances length %i sessions across %i skills with repeated and pruned observations",
    (length, minimum) => {
      let episodes: CompletedPracticeProblemFact[][] = [];
      const seen = new Set<string>();
      for (let count = 0; count < 75; count += 1) {
        const plan = composeAdaptiveCorePlan(length, episodes, count);
        expect(plan).toEqual(composeAdaptiveCorePlan(length, episodes, count));
        expect(validateCorePracticePlan(plan)).toEqual(plan);
        expect(
          new Set(plan.problemIds.map((id) => skills[id])).size,
        ).toBeGreaterThanOrEqual(minimum);
        const recentlySeen = new Set(
          episodes
            .slice(0, 3)
            .flat()
            .map(({ problemId }) => problemId),
        );
        expect(plan.problemIds.every((id) => !recentlySeen.has(id))).toBe(true);
        plan.problemIds.forEach((id) => seen.add(id));
        episodes = [
          plan.problemIds.map((id) => fact(id)),
          ...episodes.slice(0, 49),
        ];
      }
      expect(episodes).toHaveLength(50);
      expect(seen).toEqual(new Set(bankIds));
    },
  );

  it("ranks unseen tasks before seen ones and falls back to the least recent", () => {
    const episodes: CompletedPracticeProblemFact[][] = [];
    for (let start = 0; start < bankIds.length; start += 10) {
      episodes.push(bankIds.slice(start, start + 10).map((id) => fact(id)));
    }
    expect(bankIds.slice(-2)).toContain(
      composeAdaptiveCorePlan(10, episodes, 0).problemIds[0],
    );
    const unseen = episodes[0].shift()!.problemId;
    expect(composeAdaptiveCorePlan(10, episodes, 0).problemIds[0]).toBe(unseen);
  });
});

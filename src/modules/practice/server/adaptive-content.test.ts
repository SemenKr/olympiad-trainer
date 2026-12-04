import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { readAdaptiveEpisodeObservations } from "../application/adaptive-episode-observations";
import {
  PRACTICE_PACKS,
  validateCorePracticePlan,
} from "../application/completed-practice-episode";
import { practiceCheckpointId } from "../application/reasoning-checkpoint";
import {
  ADAPTIVE_CAPABILITIES,
  ADAPTIVE_CONTENT,
  ADAPTIVE_CONTENT_RELATIONSHIPS,
  isAdaptiveObservationEligible,
  type AdaptiveContentEntry,
} from "../domain/adaptive-content";
import {
  getProblemDefinition,
  PRACTICE_PROBLEM_DEFINITIONS,
} from "./problem-catalog";

describe("adaptive content", () => {
  it("classifies every stable ID in the live catalog", () => {
    const catalogIds = PRACTICE_PROBLEM_DEFINITIONS.map(({ id }) => id);
    expect(catalogIds).toHaveLength(102);
    expect(Object.keys(ADAPTIVE_CONTENT).sort()).toEqual(catalogIds.sort());

    const entries: readonly AdaptiveContentEntry[] =
      Object.values(ADAPTIVE_CONTENT);
    const capabilityCounts = Object.fromEntries(
      Object.keys(ADAPTIVE_CAPABILITIES).map((capability) => [
        capability,
        entries.filter(({ primary }) => primary === capability).length,
      ]),
    );
    expect(capabilityCounts).toEqual({
      N: 8,
      Q: 19,
      C: 24,
      E: 12,
      B: 13,
      P: 8,
      G: 18,
    });

    for (const { primary, secondary, method } of entries) {
      expect(method.trim()).not.toBe("");
      if (secondary !== undefined) {
        expect(Object.hasOwn(ADAPTIVE_CAPABILITIES, secondary)).toBe(true);
        expect(secondary).not.toBe(primary);
      }
    }
  });

  it("admits every catalog ID to the v2 protocol with the canonical checkpoint identity", () => {
    const ids = PRACTICE_PROBLEM_DEFINITIONS.map(({ id }) => id);
    for (const [index, problem] of PRACTICE_PROBLEM_DEFINITIONS.entries()) {
      const plan = {
        version: 2,
        problemIds: [
          problem.id,
          ids[(index + 1) % ids.length],
          ids[(index + 2) % ids.length],
        ],
      };
      expect(validateCorePracticePlan(plan)).toEqual(plan);
      expect(practiceCheckpointId(problem.id)).toBe(
        problem.reasoningCheckpoint?.id,
      );
    }
  });

  it("uses distinct directed relationships between known problem IDs", () => {
    expect(ADAPTIVE_CONTENT_RELATIONSHIPS).toHaveLength(17);
    expect(
      ADAPTIVE_CONTENT_RELATIONSHIPS.filter(
        ({ kind }) => kind === "reinforcement",
      ),
    ).toHaveLength(6);

    const visited = new Map<string, Set<string>>();
    for (const {
      from,
      to,
      kind,
      rationale,
    } of ADAPTIVE_CONTENT_RELATIONSHIPS) {
      expect(Object.hasOwn(ADAPTIVE_CONTENT, from)).toBe(true);
      expect(Object.hasOwn(ADAPTIVE_CONTENT, to)).toBe(true);
      expect(from).not.toBe(to);
      expect(rationale.trim()).not.toBe("");
      if (kind === "reinforcement") {
        expect(ADAPTIVE_CONTENT[from].primary).toBe(
          ADAPTIVE_CONTENT[to].primary,
        );
      }

      const targets = visited.get(from) ?? new Set();
      expect(targets.has(to)).toBe(false);
      targets.add(to);
      visited.set(from, targets);
    }
  });

  it("accepts lock observations only when carried by a v2 core plan", () => {
    for (const version of [undefined, null, 0, 1, "2", 3]) {
      expect(isAdaptiveObservationEligible("bicycle-lock-code", version)).toBe(
        false,
      );
      expect(isAdaptiveObservationEligible("coinciding-seats", version)).toBe(
        true,
      );
    }
    expect(isAdaptiveObservationEligible("bicycle-lock-code", 2)).toBe(true);
  });

  it("omits a legacy lock result while preserving it in the historical episode", () => {
    const ids = PRACTICE_PACKS.find(({ problemIds }) =>
      (problemIds as readonly string[]).includes("bicycle-lock-code"),
    )!.problemIds;
    const problems = ids.map((problemId) => ({
      problemId,
      outcome: "eventually-correct",
      skipped: false,
      validSubmissionCount: 1,
      hintLevelsExposed: [],
      solutionExposed: false,
      checkpoint: null,
    }));
    expect(
      readAdaptiveEpisodeObservations("pack", { version: 1, problems }),
    ).toEqual(
      problems.filter(({ problemId }) => problemId !== "bicycle-lock-code"),
    );
    expect(problems).toHaveLength(3);
    expect(
      readAdaptiveEpisodeObservations("core", {
        version: 2,
        plan: { version: 2, problemIds: ids },
        problems,
      }),
    ).toEqual(problems);
    expect(
      readAdaptiveEpisodeObservations("core", {
        version: 2,
        plan: { version: 2, problemIds: ids },
        problems: problems.slice().reverse(),
      }),
    ).toBeNull();
  });

  it("states the intended lock clue and has exactly one solution over distinct digit strings", () => {
    const digits = [..."0123456789"];
    const clues = [
      { guess: "829", present: 1, exact: 1 },
      { guess: "835", present: 1, exact: 0 },
      { guess: "948", present: 2, exact: 0 },
      { guess: "762", present: 0, exact: 0 },
    ];
    const solutions: string[] = [];

    for (const first of digits) {
      for (const second of digits) {
        for (const third of digits) {
          const code = [first, second, third];
          if (new Set(code).size !== 3) continue;

          if (
            clues.every(({ guess, present, exact }) => {
              const guessedDigits = [...guess];
              return (
                guessedDigits.filter((digit) => code.includes(digit)).length ===
                  present &&
                guessedDigits.filter((digit, index) => code[index] === digit)
                  .length === exact
              );
            })
          ) {
            solutions.push(code.join(""));
          }
        }
      }
    }

    const { statement, assessment } = getProblemDefinition("bicycle-lock-code");
    expect(statement).toContain(
      "В попытке 829 ровно одна цифра входит в код и стоит на своём месте. Две остальные цифры из этой попытки в код не входят.",
    );
    expect(solutions).toEqual(["459"]);
    expect(assessment).toEqual({
      kind: "nonnegative-integer",
      expectedAnswer: "459",
    });
  });
});

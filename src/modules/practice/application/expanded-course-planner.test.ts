import { describe, expect, it } from "vitest";
import type { CompletedPracticeProblemFact } from "./completed-practice-episode";
import { composeCoursePracticePlan } from "./russian-practice-planner";
import { practiceCourseContent } from "../domain/practice-course";

const courses = [
  {
    subject: "informatics",
    count: 32,
    starter: ["inf5-01", "inf5-07", "inf5-13"],
  },
  {
    subject: "literature",
    count: 30,
    starter: ["lit5-04", "lit5-16", "lit5-01"],
  },
] as const;
const integratedCourses = courses.filter(
  ({ subject, count }) => practiceCourseContent[subject].bank.length > count,
);

function result(
  problemId: string,
  kind: "first" | "retry" | "hint" | "miss" | "solution" | "skip",
): CompletedPracticeProblemFact {
  return {
    problemId,
    outcome:
      kind === "skip"
        ? "no-valid-submissions"
        : kind === "miss"
          ? "incorrect-only"
          : "eventually-correct",
    validSubmissionCount: kind === "skip" ? 0 : kind === "retry" ? 2 : 1,
    hintLevelsExposed: kind === "hint" ? ["focus"] : [],
    solutionExposed: kind === "solution",
    skipped: kind === "skip",
    checkpoint: null,
  };
}

describe.each(integratedCourses)(
  "$subject V2 selection",
  ({ subject, count, starter }) => {
    const bank = practiceCourseContent[subject].bank;
    const byId = new Map<
      string,
      { id: string; skill: string; band: number; workId?: string }
    >(bank.map((item) => [item.id, item]));
    const expansion = new Set(bank.slice(count).map(({ id }) => id as string));
    const plan = (
      history: readonly (readonly CompletedPracticeProblemFact[])[],
      finishes: number,
      enabled: boolean,
    ) =>
      composeCoursePracticePlan(subject, history, finishes, undefined, enabled)
        .problemIds;

    it("pins startup and preserves the effective support slot", () => {
      expect(plan([], 0, true)).toEqual(starter);
      expect(plan([], 0, false)).toEqual(starter);

      const history = [
        starter.map((id, i) => result(id, i === 0 ? "miss" : "first")),
      ];
      const baseline = plan(history, 1, false);
      expect(byId.get(baseline[0])?.skill).toBe(byId.get(starter[0])?.skill);
      expect(plan(history, 1, true)[0]).toBe(baseline[0]);
    });

    it("reserves a single slot and balances retained distinct outcomes through three trajectories", () => {
      for (const style of ["first", "hint", "mixed"] as const) {
        const history: CompletedPracticeProblemFact[][] = [];
        const bandsBySkill = new Map<string, Set<number>>();
        const distinctExpansion = new Set<string>();
        for (let finishes = 0; finishes < 200; finishes++) {
          const retained = history.slice(0, 50);
          const selected = plan(retained, finishes, true);
          expect(plan(retained, finishes, true)).toEqual(selected);
          expect(selected).not.toContain("lit5-18");
          const items = selected.map((id) => byId.get(id)!);
          expect(new Set(items.map(({ skill }) => skill)).size).toBe(3);
          if (subject === "literature")
            expect(new Set(items.map(({ workId }) => workId)).size).toBe(3);
          const extended = items.filter(({ id }) => expansion.has(id));
          expect(extended.length).toBeLessThanOrEqual(1);
          for (const item of extended) {
            distinctExpansion.add(item.id);
            const bands = bandsBySkill.get(item.skill) ?? new Set();
            bands.add(item.band);
            bandsBySkill.set(item.skill, bands);
            const successful = retained
              .flat()
              .filter(
                (fact) =>
                  byId.get(fact.problemId)?.skill === item.skill &&
                  fact.outcome === "eventually-correct" &&
                  fact.validSubmissionCount === 1 &&
                  fact.hintLevelsExposed.length === 0 &&
                  !fact.solutionExposed,
              );
            if (item.band >= 1) expect(successful.length).toBeGreaterThan(0);
            if (item.band === 2)
              expect(
                new Set(
                  successful
                    .map((fact) => byId.get(fact.problemId)!)
                    .filter((candidate) => candidate.band === 1)
                    .map((candidate) => candidate.workId ?? candidate.id),
                ).size,
              ).toBeGreaterThanOrEqual(2);
          }
          const mixed = ["first", "miss", "retry"] as const;
          history.unshift(
            selected.map((id, i) =>
              result(
                id,
                style === "mixed"
                  ? mixed[(i + finishes) % mixed.length]
                  : style,
              ),
            ),
          );
        }
        if (style === "hint") {
          expect(distinctExpansion.size).toBe(
            bank.slice(count).filter(({ band }) => band === 0).length,
          );
        } else if (style === "first") {
          expect(bandsBySkill.size).toBe(
            Object.keys(practiceCourseContent[subject].skills).length,
          );
          expect(
            new Set([...bandsBySkill.values()].flatMap((set) => [...set])),
          ).toEqual(new Set([0, 1, 2]));
        }
      }
    });

    it.each(["retry", "hint", "solution", "skip"] as const)(
      "keeps intermediate and extension locked on %s evidence",
      (kind) => {
        const ids = bank.filter(({ band }) => band === 1).map(({ id }) => id);
        const selected = plan([ids.map((id) => result(id, kind))], 2, true);
        expect(
          selected
            .filter((id) => expansion.has(id))
            .every((id) => byId.get(id)?.band === 0),
        ).toBe(true);
      },
    );
  },
);

if (practiceCourseContent.informatics.bank.length > 32)
  it("keeps the Informatics V1 transfer before a V2 substitution", () => {
    const history = [
      ["inf5-01", "inf5-07", "inf5-13"].map((id) => result(id, "first")),
    ];
    expect(
      composeCoursePracticePlan("informatics", history, 1, undefined, true)
        .problemIds,
    ).toEqual(["inf5-08", "inf5-16", "inf5-22"]);
  });

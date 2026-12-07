import {
  RUSSIAN_BANK,
  RUSSIAN_SKILLS,
  type RussianPracticePlan,
} from "../domain/practice-course";
import type { CompletedPracticeProblemFact } from "./completed-practice-episode";

export function unassistedSuccess(fact: CompletedPracticeProblemFact) {
  return (
    fact.outcome === "eventually-correct" &&
    fact.hintLevelsExposed.length === 0 &&
    !fact.solutionExposed
  );
}

function rotate<T>(values: readonly T[], count: number): T[] {
  const offset = count % values.length;
  return [...values.slice(offset), ...values.slice(0, offset)];
}

export function composeRussianPracticePlan(
  episodes: readonly (readonly CompletedPracticeProblemFact[])[],
  finishes: number,
): RussianPracticePlan {
  const ordered = rotate(RUSSIAN_BANK, finishes);
  const skillOrder = rotate(Object.keys(RUSSIAN_SKILLS), finishes);
  const byId = new Map(RUSSIAN_BANK.map((item) => [item.id, item]));
  const seen = new Map<string, number>();
  const successfulSkills = new Set<string>();
  episodes.forEach((facts, recency) => {
    for (const fact of facts) {
      const item = byId.get(fact.problemId);
      if (!item) continue;
      if (!seen.has(item.id)) seen.set(item.id, recency);
      if (unassistedSuccess(fact)) successfulSkills.add(item.skill);
    }
  });
  const recency = (id: string) => seen.get(id) ?? episodes.length;
  const candidates = ordered.filter(
    ({ skill, band }) =>
      band < 2 ||
      successfulSkills.has(skill) ||
      RUSSIAN_BANK.every(
        (item) => item.skill !== skill || item.band === 2 || seen.has(item.id),
      ),
  );
  const chosen: (typeof RUSSIAN_BANK)[number][] = [];

  if (finishes % 2 === 1) {
    for (const fact of episodes[0] ?? []) {
      if (
        fact.skipped ||
        fact.validSubmissionCount === 0 ||
        unassistedSuccess(fact)
      )
        continue;
      const skill = byId.get(fact.problemId)?.skill;
      const focus = candidates
        .filter(
          (item) =>
            item.skill === skill && item.id !== fact.problemId && item.band < 2,
        )
        .sort((a, b) => recency(b.id) - recency(a.id))[0];
      if (focus) {
        chosen.push(focus);
        break;
      }
    }
  }

  const breadth = [...candidates].sort(
    (a, b) =>
      recency(b.id) - recency(a.id) ||
      skillOrder.indexOf(a.skill) - skillOrder.indexOf(b.skill) ||
      a.band - b.band,
  );
  for (const item of breadth) {
    if (chosen.length === 3) break;
    if (!chosen.some(({ skill }) => skill === item.skill)) chosen.push(item);
  }

  return {
    version: 3,
    grade: 5,
    subject: "russian",
    policy: 1,
    problemIds: chosen.map(({ id }) => id),
  };
}

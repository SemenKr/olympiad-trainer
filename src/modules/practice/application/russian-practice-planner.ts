import {
  INFORMATICS_BANK,
  INFORMATICS_SKILLS,
  type CoursePracticePlan,
  type CoursePracticeSubject,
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

type BankEntry = Readonly<{ id: string; skill: string; band: number }>;
type CourseHistory = readonly (readonly CompletedPracticeProblemFact[])[];

function selectProblemIds(
  bank: readonly BankEntry[],
  skills: readonly string[],
  episodes: CourseHistory,
  finishes: number,
): string[] {
  const ordered = rotate(bank, finishes);
  const skillOrder = rotate(skills, finishes);
  const byId = new Map(bank.map((item) => [item.id, item]));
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
      bank.every(
        (item) => item.skill !== skill || item.band === 2 || seen.has(item.id),
      ),
  );
  const chosen: BankEntry[] = [];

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

  return chosen.map(({ id }) => id);
}

export function composeRussianPracticePlan(
  episodes: CourseHistory,
  finishes: number,
): RussianPracticePlan {
  const problemIds = selectProblemIds(
    RUSSIAN_BANK,
    Object.keys(RUSSIAN_SKILLS),
    episodes,
    finishes,
  );
  return { version: 3, grade: 5, subject: "russian", policy: 1, problemIds };
}

export function composeCoursePracticePlan(
  subject: CoursePracticeSubject,
  episodes: CourseHistory,
  finishes: number,
): CoursePracticePlan {
  if (subject === "russian")
    return composeRussianPracticePlan(episodes, finishes);
  const problemIds = selectProblemIds(
    INFORMATICS_BANK,
    Object.keys(INFORMATICS_SKILLS),
    episodes,
    finishes,
  );
  return {
    version: 4,
    grade: 5,
    subject: "informatics",
    policy: 1,
    problemIds,
  };
}

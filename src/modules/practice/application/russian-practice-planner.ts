import {
  INFORMATICS_BANK,
  INFORMATICS_SKILLS,
  type CoursePracticePlan,
  type CoursePracticeSubject,
  type LiteraturePracticePlan,
  RUSSIAN_BANK,
  RUSSIAN_SKILLS,
  type RussianPracticePlan,
} from "../domain/practice-course";
import { LITERATURE_BANK, LITERATURE_SKILLS } from "../domain/literature-bank";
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

type BankEntry = Readonly<{
  id: string;
  skill: string;
  band: number;
  workId?: string;
}>;
type CourseHistory = readonly (readonly CompletedPracticeProblemFact[])[];

function selectProblemIds(
  bank: readonly BankEntry[],
  skills: readonly string[],
  episodes: CourseHistory,
  finishes: number,
  distinctWorks = false,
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
  const focusCandidates: BankEntry[] = [];

  if (finishes % 2 === 1) {
    for (const fact of episodes[0] ?? []) {
      if (
        fact.skipped ||
        fact.validSubmissionCount === 0 ||
        unassistedSuccess(fact)
      )
        continue;
      const source = byId.get(fact.problemId);
      const focus = candidates
        .filter(
          (item) =>
            item.skill === source?.skill &&
            item.id !== fact.problemId &&
            item.band < 2,
        )
        .sort(
          (a, b) =>
            (distinctWorks
              ? Number(a.workId === source?.workId) -
                Number(b.workId === source?.workId)
              : 0) || recency(b.id) - recency(a.id),
        );
      if (distinctWorks) {
        focusCandidates.push(...focus);
      } else if (focus[0]) {
        chosen.push(focus[0]);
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
  if (distinctWorks) return selectDistinctWorks(breadth, focusCandidates);
  for (const item of breadth) {
    if (chosen.length === 3) break;
    if (!chosen.some(({ skill }) => skill === item.skill)) chosen.push(item);
  }

  return chosen.map(({ id }) => id);
}

function selectDistinctWorks(
  breadth: readonly BankEntry[],
  focusCandidates: readonly BankEntry[],
): string[] {
  const compatible = (first: BankEntry, second: BankEntry) =>
    first.skill !== second.skill && first.workId !== second.workId;
  for (const first of [...focusCandidates, ...breadth]) {
    const peers = breadth.filter((item) => compatible(first, item));
    for (const second of peers) {
      const third = peers.find((item) => compatible(second, item));
      if (third) return [first.id, second.id, third.id];
    }
  }
  throw new Error("Literature bank has no eligible practice triple.");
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
  if (subject === "literature")
    return composeLiteraturePracticePlan(episodes, finishes);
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

function composeLiteraturePracticePlan(
  episodes: CourseHistory,
  finishes: number,
): LiteraturePracticePlan {
  return {
    version: 5,
    grade: 5,
    subject: "literature",
    policy: 1,
    problemIds: selectProblemIds(
      LITERATURE_BANK,
      Object.keys(LITERATURE_SKILLS),
      episodes,
      finishes,
      true,
    ),
  };
}

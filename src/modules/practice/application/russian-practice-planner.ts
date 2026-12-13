import {
  INFORMATICS_BANK,
  INFORMATICS_SKILLS,
  type CoursePracticePlan,
  type CoursePracticeSubject,
  type LiteraturePracticePlan,
  RUSSIAN_BANK,
  RUSSIAN_REHEARSAL_BANK,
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

type CourseSelection = {
  readonly problemIds: string[];
  readonly hasSupportSlot: boolean;
};

function selectCourseProblems(
  bank: readonly BankEntry[],
  skills: readonly string[],
  episodes: CourseHistory,
  finishes: number,
  distinctWorks = false,
  knownBank = bank,
): CourseSelection {
  const ordered = rotate(bank, finishes);
  const skillOrder = rotate(skills, finishes);
  const byId = new Map(knownBank.map((item) => [item.id, item]));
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
  const hasSupportSlot = chosen.length > 0;
  for (const item of breadth) {
    if (chosen.length === 3) break;
    if (!chosen.some(({ skill }) => skill === item.skill)) chosen.push(item);
  }

  return { problemIds: chosen.map(({ id }) => id), hasSupportSlot };
}

function selectDistinctWorks(
  breadth: readonly BankEntry[],
  focusCandidates: readonly BankEntry[],
): CourseSelection {
  const compatible = (first: BankEntry, second: BankEntry) =>
    first.skill !== second.skill && first.workId !== second.workId;
  for (const first of [...focusCandidates, ...breadth]) {
    const peers = breadth.filter((item) => compatible(first, item));
    for (const second of peers) {
      const third = peers.find((item) => compatible(second, item));
      if (third)
        return {
          problemIds: [first.id, second.id, third.id],
          hasSupportSlot: focusCandidates.includes(first),
        };
    }
  }
  throw new Error("Literature bank has no eligible practice triple.");
}

export function composeRussianPracticePlan(
  episodes: CourseHistory,
  finishes: number,
  rehearsalBankEnabled = false,
): RussianPracticePlan {
  const { problemIds } = selectCourseProblems(
    rehearsalBankEnabled ? RUSSIAN_REHEARSAL_BANK : RUSSIAN_BANK,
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
  informaticsTransfer?: { readonly possiblySeenTargetIds: readonly string[] },
  expandedBankEnabled = false,
): CoursePracticePlan {
  if (subject === "russian")
    return composeRussianPracticePlan(episodes, finishes, expandedBankEnabled);
  if (subject === "literature")
    return composeLiteraturePracticePlan(
      episodes,
      finishes,
      expandedBankEnabled,
    );
  const expand = expandedBankEnabled && expandedInformaticsBank.length > 0;
  const selection = selectCourseProblems(
    ordinaryInformaticsBank,
    Object.keys(INFORMATICS_SKILLS),
    episodes,
    finishes,
    false,
    INFORMATICS_BANK,
  );
  const usedTransfer =
    finishes > 0 &&
    (informaticsTransfer || expand) &&
    applyInformaticsTransfer(
      selection,
      episodes,
      informaticsTransfer?.possiblySeenTargetIds ?? [],
      expand,
    );
  if (expand && finishes > 0 && !usedTransfer)
    applyBankExpansion(
      selection,
      INFORMATICS_BANK,
      expandedInformaticsBank,
      episodes,
    );
  return {
    version: 4,
    grade: 5,
    subject: "informatics",
    policy: 1,
    problemIds: selection.problemIds,
  };
}

export const INFORMATICS_TRANSFERS = [
  ["inf5-07", "inf5-08"],
  ["inf5-04", "inf5-31"],
  ["inf5-31", "inf5-32"],
] as const;

const informaticsSkillById = new Map(
  INFORMATICS_BANK.map(({ id, skill }) => [id, skill]),
);

// The immutable starter bank precedes both adopted transfers and the V2 additions.
const ordinaryInformaticsBank = INFORMATICS_BANK.slice(0, 30);
const expandedInformaticsBank = INFORMATICS_BANK.slice(32);

function firstValidUnaidedSuccess(fact: CompletedPracticeProblemFact) {
  return (
    !fact.skipped && fact.validSubmissionCount === 1 && unassistedSuccess(fact)
  );
}

function applyInformaticsTransfer(
  { problemIds, hasSupportSlot }: CourseSelection,
  episodes: CourseHistory,
  possiblySeenTargetIds: readonly string[],
  preserveSupport: boolean,
) {
  const facts = episodes.flat();
  const seenIds = new Set([
    ...facts.map(({ problemId }) => problemId),
    ...possiblySeenTargetIds,
  ]);
  for (const [prerequisite, target] of INFORMATICS_TRANSFERS) {
    const skill = informaticsSkillById.get(target);
    if (
      !skill ||
      seenIds.has(target) ||
      !facts.some(
        (fact) =>
          fact.problemId === prerequisite && firstValidUnaidedSuccess(fact),
      )
    )
      continue;
    const slot = problemIds.findIndex(
      (id) => informaticsSkillById.get(id) === skill,
    );
    if (
      slot < 0 ||
      (preserveSupport &&
        hasSupportSlot &&
        slot === 0 &&
        problemIds[slot] !== target)
    )
      continue;
    problemIds[slot] = target;
    return true;
  }
  return false;
}

const expandedLiteratureBank: readonly BankEntry[] = LITERATURE_BANK.slice(30);
const ordinaryLiteratureBank = LITERATURE_BANK.slice(0, 30).filter(
  ({ id }) =>
    id !== "lit5-18" ||
    !expandedLiteratureBank.some((item) => item.id === "lit5-101"),
);

function composeLiteraturePracticePlan(
  episodes: CourseHistory,
  finishes: number,
  expandedBankEnabled: boolean,
): LiteraturePracticePlan {
  const selection = selectCourseProblems(
    ordinaryLiteratureBank,
    Object.keys(LITERATURE_SKILLS),
    episodes,
    finishes,
    true,
    LITERATURE_BANK,
  );
  if (expandedBankEnabled && finishes > 0)
    applyBankExpansion(
      selection,
      LITERATURE_BANK,
      expandedLiteratureBank,
      episodes,
    );
  return {
    version: 5,
    grade: 5,
    subject: "literature",
    policy: 1,
    problemIds: selection.problemIds,
  };
}

function applyBankExpansion(
  { problemIds, hasSupportSlot }: CourseSelection,
  bank: readonly BankEntry[],
  expandedBank: readonly BankEntry[],
  episodes: CourseHistory,
) {
  const byId = new Map(bank.map((item) => [item.id, item]));
  const expandedIds = new Set(expandedBank.map(({ id }) => id));
  const facts = episodes.flat();
  const seen = new Set(facts.map(({ problemId }) => problemId));
  const seenWorks = new Set(
    facts.map((fact) => byId.get(fact.problemId)?.workId),
  );
  const counts = new Map<string, number>();
  for (const { problemId } of facts) {
    if (!expandedIds.has(problemId)) continue;
    const item = byId.get(problemId)!;
    counts.set(item.skill, (counts.get(item.skill) ?? 0) + 1);
  }
  const slots = problemIds
    .map((id, index) => ({ item: byId.get(id)!, index }))
    .filter(({ index }) => !hasSupportSlot || index !== 0)
    .sort(
      (a, b) =>
        (counts.get(a.item.skill) ?? 0) - (counts.get(b.item.skill) ?? 0),
    );

  for (const { item, index } of slots) {
    const skill = item.skill;
    const successes = facts
      .filter(firstValidUnaidedSuccess)
      .map(({ problemId }) => byId.get(problemId))
      .filter((candidate) => candidate?.skill === skill);
    const intermediateEvidence = new Set(
      successes
        .filter((candidate) => candidate?.band === 1)
        .map((candidate) => candidate!.workId ?? candidate!.id),
    );
    const maxBand =
      intermediateEvidence.size >= 2 ? 2 : successes.length > 0 ? 1 : 0;
    const workIds = new Set(
      problemIds
        .filter((_, slot) => slot !== index)
        .map((id) => byId.get(id)?.workId),
    );
    const skillBank = expandedBank.filter(
      (candidate) => candidate.skill === skill,
    );
    const eligible = skillBank.filter(
      (candidate) =>
        candidate.band <= maxBand &&
        (!candidate.workId || !workIds.has(candidate.workId)),
    );
    if (eligible.length === 0) continue;
    const unseen = eligible.filter(({ id }) => !seen.has(id));
    if (unseen.length === 0) {
      const recency = (id: string) =>
        facts.findIndex(({ problemId }) => problemId === id);
      problemIds[index] = eligible.sort(
        (a, b) => recency(b.id) - recency(a.id),
      )[0].id;
      return;
    }

    const bandCounts = [0, 0, 0];
    const lastInBand: (string | undefined)[] = [];
    for (const { problemId } of facts) {
      const previous = byId.get(problemId);
      if (previous?.skill !== skill || !expandedIds.has(problemId)) continue;
      bandCounts[previous.band]++;
      lastInBand[previous.band] ??= problemId;
    }
    const band = unseen
      .map((candidate) => candidate.band)
      .sort((a, b) => bandCounts[a] - bandCounts[b] || b - a)[0];
    const ring = skillBank.filter((candidate) => candidate.band === band);
    const next = ring.findIndex(({ id }) => id === lastInBand[band]) + 1;
    const unseenIds = new Set(unseen.map(({ id }) => id));
    const rotated = rotate(ring, next).filter(({ id }) => unseenIds.has(id));
    problemIds[index] =
      rotated.find(
        (candidate) => !candidate.workId || !seenWorks.has(candidate.workId),
      )?.id ?? rotated[0].id;
    return;
  }
}

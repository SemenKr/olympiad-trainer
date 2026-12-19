import "server-only";

import {
  PUBLIC_MATHEMATICS_PROBLEM_IDS,
  SELECTED_PRACTICE_VERSION,
  type SelectedPracticePlan,
} from "../application/completed-practice-episode";
import {
  INFORMATICS_BANK,
  INFORMATICS_BASE_BANK,
  practiceCourseContent,
  type PracticeSubject,
} from "../domain/practice-course";
import {
  LEGACY_LITERATURE_PROBLEM_ID,
  LITERATURE_BASE_BANK,
} from "../domain/literature-bank";
import {
  ADAPTIVE_CONTENT,
  type AdaptiveCapability,
  type AdaptiveContentProblemId,
} from "../domain/adaptive-content";
import {
  coursePracticeStartEnabled,
  expandedCoursePracticeEnabled,
  informaticsLearningQualityEnabled,
} from "./russian-practice-admission";
import { getProblemDefinition } from "./problem-catalog";

export type CatalogTask = Readonly<{
  id: string;
  title: string;
  topic: string;
  skill: string;
  band: number | null;
}>;

const catalogMathSkills: Partial<
  Record<AdaptiveContentProblemId, AdaptiveCapability>
> = {
  "alternating-queue-swaps": "E",
  "winter-day-number": "Q",
};

const mathLabels: Record<AdaptiveCapability, readonly [string, string]> = {
  N: ["Числа и величины", "Находить свойства чисел"],
  Q: ["Числа и величины", "Связывать величины"],
  C: ["Логика и подсчёт", "Согласовывать условия"],
  E: ["Логика и подсчёт", "Перебирать случаи без повторов"],
  B: ["Логика и подсчёт", "Доказывать границу или гарантию"],
  P: ["Закономерности", "Отслеживать изменения и циклы"],
  G: ["Геометрия", "Рассуждать о форме и размере"],
};

// Provisional calibration of reviewed examples. Unrated tasks remain discoverable.
const mathBands = {
  "coinciding-seats": 0,
  "granddaughters-first": 0,
  "diamond-emerald-balance": 0,
  "chocolate-promotion-price": 0,
  "school-lesson-teacher-count": 0,
  "cutout-area-ratio": 1,
  "exact-coin-payments": 1,
  "alternating-queue-swaps": 1,
  "guaranteed-sock-pair": 1,
  "table-impossible-sums": 2,
  "boastful-fisherman-streak": 2,
  "equal-triangle-digit-products": 2,
  "nested-corner-tilings": 2,
} as const satisfies Partial<Record<AdaptiveContentProblemId, number>>;

const topics = {
  "ru.sound": "Звуки и буквы",
  "ru.meaning": "Слово",
  "ru.structure": "Слово",
  "ru.forms": "Слово",
  "ru.syntax": "Предложение и текст",
  "ru.text": "Предложение и текст",
  "inf.data": "Данные и алгоритмы",
  "inf.executor": "Данные и алгоритмы",
  "inf.codes": "Коды и выбор",
  "inf.routes": "Маршруты и поиск",
  "inf.search": "Маршруты и поиск",
} as const;

function catalogBank(subject: Exclude<PracticeSubject, "mathematics">) {
  const expanded = expandedCoursePracticeEnabled(subject);
  switch (subject) {
    case "russian":
      return expanded
        ? practiceCourseContent.russian.bank
        : practiceCourseContent.russian.bank.slice(0, 30);
    case "informatics":
      return expanded
        ? INFORMATICS_BANK
        : informaticsLearningQualityEnabled()
          ? INFORMATICS_BANK.slice(0, 32)
          : INFORMATICS_BASE_BANK;
    case "literature":
      return (
        expanded ? practiceCourseContent.literature.bank : LITERATURE_BASE_BANK
      ).filter(({ id }) => id !== LEGACY_LITERATURE_PROBLEM_ID);
  }
}

export function canStartCatalogTask(subject: PracticeSubject) {
  return subject === "mathematics" || coursePracticeStartEnabled(subject);
}

export function selectedPracticePlan(
  subject: PracticeSubject,
  problemId: unknown,
): SelectedPracticePlan | null {
  if (typeof problemId !== "string") return null;
  const admitted =
    subject === "mathematics"
      ? PUBLIC_MATHEMATICS_PROBLEM_IDS.has(problemId)
      : catalogBank(subject).some(({ id }) => id === problemId);
  return admitted
    ? {
        version: SELECTED_PRACTICE_VERSION,
        grade: 5,
        subject,
        problemIds: [problemId],
      }
    : null;
}

export function readTaskCatalog(
  subject: PracticeSubject,
): readonly CatalogTask[] {
  if (subject === "mathematics") {
    return Array.from(PUBLIC_MATHEMATICS_PROBLEM_IDS, (id) => {
      const metadata = ADAPTIVE_CONTENT[id as AdaptiveContentProblemId];
      const [topic, skill] =
        mathLabels[
          catalogMathSkills[id as AdaptiveContentProblemId] ?? metadata.primary
        ];
      return {
        id,
        title: getProblemDefinition(id).title,
        topic,
        skill,
        band: (mathBands as Readonly<Record<string, number>>)[id] ?? null,
      };
    });
  }
  return catalogBank(subject).map(({ id, skill, band }) => {
    const problem = getProblemDefinition(id);
    return {
      id,
      title: problem.title,
      topic:
        skill in topics
          ? topics[skill as keyof typeof topics]
          : problem.reading!.title,
      skill: (
        practiceCourseContent[subject].skills as Readonly<
          Record<string, string>
        >
      )[skill],
      band,
    };
  });
}

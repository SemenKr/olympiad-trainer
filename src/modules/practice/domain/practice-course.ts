import { LITERATURE_BANK, LITERATURE_SKILLS } from "./literature-bank";
import { INFORMATICS_V2_BANK } from "./informatics-v2-bank";
import { RUSSIAN_BATCH_3 } from "./russian-rehearsal-bank";

export const PRACTICE_COURSES = {
  mathematics: { grade: 5, label: "Математика" },
  russian: { grade: 5, label: "Русский язык" },
  informatics: { grade: 5, label: "Информатика" },
  literature: { grade: 5, label: "Литература" },
} as const;

export type PracticeSubject = keyof typeof PRACTICE_COURSES;

export function readPracticeSubject(
  grade: unknown,
  subject: unknown,
): PracticeSubject | null {
  if (grade === undefined && subject === undefined) return "mathematics";
  return grade === "5" &&
    typeof subject === "string" &&
    Object.hasOwn(PRACTICE_COURSES, subject)
    ? (subject as PracticeSubject)
    : null;
}

export const RUSSIAN_SKILLS = {
  "ru.sound": "Звуки и буквы",
  "ru.meaning": "Значение слова",
  "ru.structure": "Состав и написание слова",
  "ru.forms": "Формы слов",
  "ru.syntax": "Устройство предложения",
  "ru.text": "Связь в тексте",
} as const;

const skills = Object.keys(RUSSIAN_SKILLS) as (keyof typeof RUSSIAN_SKILLS)[];

export const RUSSIAN_BANK = Array.from({ length: 30 }, (_, index) => ({
  id: `ru5-${String(index + 1).padStart(2, "0")}`,
  skill: skills[Math.floor(index / 5)],
  band: index % 5 === 0 ? 0 : index % 5 <= 2 ? 1 : 2,
}));

export const RUSSIAN_REHEARSAL_BANK = [
  ...RUSSIAN_BANK,
  { id: "ru5-31", skill: "ru.meaning", band: 1 },
  { id: "ru5-32", skill: "ru.meaning", band: 2 },
  { id: "ru5-33", skill: "ru.syntax", band: 1 },
  { id: "ru5-34", skill: "ru.syntax", band: 2 },
  { id: "ru5-35", skill: "ru.text", band: 1 },
  { id: "ru5-36", skill: "ru.text", band: 2 },
  ...RUSSIAN_BATCH_3,
] as const;

const russianIds = new Set(RUSSIAN_REHEARSAL_BANK.map(({ id }) => id));

export type RussianPracticePlan = Readonly<{
  version: 3;
  grade: 5;
  subject: "russian";
  policy: 1;
  problemIds: readonly string[];
}>;

export function readRussianPracticePlan(
  value: Record<string, unknown>,
): RussianPracticePlan | null {
  const ids: unknown = value.problemIds;
  if (
    Object.keys(value).length !== 5 ||
    value.version !== 3 ||
    value.grade !== 5 ||
    value.subject !== "russian" ||
    value.policy !== 1 ||
    !Array.isArray(ids) ||
    ids.length !== 3 ||
    new Set(ids).size !== 3 ||
    !Array.from(ids).every((id) => typeof id === "string" && russianIds.has(id))
  )
    return null;
  return {
    version: 3,
    grade: 5,
    subject: "russian",
    policy: 1,
    problemIds: ids,
  };
}

export const INFORMATICS_SKILLS = {
  "inf.data": "Данные и последовательности",
  "inf.executor": "Исполнитель",
  "inf.codes": "Коды, порядок и выбор",
  "inf.routes": "Маршруты и обработка данных",
  "inf.search": "Поиск, проверка и стратегия",
} as const;

// Training bands in dossier order, independent of olympiad source metadata.
const informaticsBands = [
  ["inf.data", [0, 0, 0, 0, 0, 0]],
  ["inf.executor", [0, 1, 0, 1, 1, 2]],
  ["inf.codes", [0, 1, 1, 0, 1, 2]],
  ["inf.routes", [1, 1, 2, 0, 0, 1]],
  ["inf.search", [0, 1, 2, 1, 2, 2]],
] as const satisfies readonly [
  keyof typeof INFORMATICS_SKILLS,
  readonly number[],
][];

export const INFORMATICS_BASE_BANK = informaticsBands.flatMap(
  ([skill, bands], section) =>
    bands.map((band, index) => ({
      id: `inf5-${String(section * 6 + index + 1).padStart(2, "0")}`,
      skill,
      band,
    })),
);

export const INFORMATICS_BANK = [
  ...INFORMATICS_BASE_BANK,
  { id: "inf5-31", skill: "inf.data", band: 1 },
  { id: "inf5-32", skill: "inf.data", band: 1 },
  ...INFORMATICS_V2_BANK,
] as const;

export type InformaticsPracticePlan = Readonly<{
  version: 4;
  grade: 5;
  subject: "informatics";
  policy: 1;
  problemIds: readonly string[];
}>;

export const COURSE_PLAN_VERSIONS = {
  russian: 3,
  informatics: 4,
  literature: 5,
} as const;

export type LiteraturePracticePlan = Readonly<{
  version: 5;
  grade: 5;
  subject: "literature";
  policy: 1;
  problemIds: readonly string[];
}>;

export type CoursePracticePlan =
  RussianPracticePlan | InformaticsPracticePlan | LiteraturePracticePlan;
export type CoursePracticePlanVersion = CoursePracticePlan["version"];

export function isCoursePlanVersion(
  value: unknown,
): value is CoursePracticePlanVersion {
  return value === 3 || value === 4 || value === 5;
}

export function isCoursePracticeSubject(
  value: unknown,
): value is CoursePracticeSubject {
  return (
    typeof value === "string" && Object.hasOwn(COURSE_PLAN_VERSIONS, value)
  );
}
export type CoursePracticeSubject = CoursePracticePlan["subject"];

const informaticsIds = new Set(INFORMATICS_BANK.map(({ id }) => id));

export function readInformaticsPracticePlan(
  value: Record<string, unknown>,
): InformaticsPracticePlan | null {
  const ids = value.problemIds;
  if (
    Object.keys(value).length !== 5 ||
    value.version !== 4 ||
    value.grade !== 5 ||
    value.subject !== "informatics" ||
    value.policy !== 1 ||
    !Array.isArray(ids) ||
    ids.length !== 3 ||
    new Set(ids).size !== 3 ||
    !Array.from(ids).every(
      (id) => typeof id === "string" && informaticsIds.has(id),
    )
  )
    return null;
  return {
    version: 4,
    grade: 5,
    subject: "informatics",
    policy: 1,
    problemIds: ids,
  };
}

export function readCoursePracticePlan(
  value: Record<string, unknown>,
): CoursePracticePlan | null {
  switch (value.version) {
    case 3:
      return readRussianPracticePlan(value);
    case 4:
      return readInformaticsPracticePlan(value);
    case 5:
      return readLiteraturePracticePlan(value);
    default:
      return null;
  }
}

const literatureById = new Map<string, (typeof LITERATURE_BANK)[number]>(
  LITERATURE_BANK.map((item) => [item.id, item]),
);

function readLiteraturePracticePlan(
  value: Record<string, unknown>,
): LiteraturePracticePlan | null {
  const ids: unknown = value.problemIds;
  if (
    Object.keys(value).length !== 5 ||
    value.version !== 5 ||
    value.grade !== 5 ||
    value.subject !== "literature" ||
    value.policy !== 1 ||
    !Array.isArray(ids) ||
    ids.length !== 3 ||
    new Set(ids).size !== 3 ||
    !Array.from(ids).every(
      (id) => typeof id === "string" && literatureById.has(id),
    )
  )
    return null;
  return {
    version: 5,
    grade: 5,
    subject: "literature",
    policy: 1,
    problemIds: ids,
  };
}

export const practiceCourseContent = {
  russian: { bank: RUSSIAN_REHEARSAL_BANK, skills: RUSSIAN_SKILLS },
  informatics: { bank: INFORMATICS_BANK, skills: INFORMATICS_SKILLS },
  literature: { bank: LITERATURE_BANK, skills: LITERATURE_SKILLS },
} as const;

export const PRACTICE_COURSES = {
  mathematics: { grade: 5, label: "Математика" },
  russian: { grade: 5, label: "Русский язык" },
} as const;

export type PracticeSubject = keyof typeof PRACTICE_COURSES;

export function readPracticeSubject(
  grade: unknown,
  subject: unknown,
): PracticeSubject | null {
  if (grade === undefined && subject === undefined) return "mathematics";
  return grade === "5" && (subject === "mathematics" || subject === "russian")
    ? subject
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

const russianIds = new Set(RUSSIAN_BANK.map(({ id }) => id));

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

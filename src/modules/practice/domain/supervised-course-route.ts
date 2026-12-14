import type {
  InformaticsPracticePlan,
  LiteraturePracticePlan,
  RussianPracticePlan,
} from "./practice-course";

const russianPlan: RussianPracticePlan = {
  version: 3,
  grade: 5,
  subject: "russian",
  policy: 1,
  problemIds: ["ru5-06", "ru5-08", "ru5-10"],
};

const informaticsPlan: InformaticsPracticePlan = {
  version: 4,
  grade: 5,
  subject: "informatics",
  policy: 1,
  problemIds: ["inf5-07", "inf5-08", "inf5-11"],
};

const literaturePlan: LiteraturePracticePlan = {
  version: 5,
  grade: 5,
  subject: "literature",
  policy: 1,
  problemIds: ["lit5-03", "lit5-06", "lit5-29"],
};

export const supervisedCourseRoutes = {
  russian: {
    title: "Проверка слова по контексту",
    steps: [
      "Сделай замену и проверь, сохранился ли смысл.",
      "Сопоставь признак слова с описанием предмета.",
      "В незнакомой задаче проверь свой выбор в каждом контексте.",
    ],
    plan: russianPlan,
  },
  informatics: {
    title: "От команды к состоянию",
    steps: [
      "Для каждой команды запиши состояние до и после хода.",
      "В обратной задаче покажи, с какой команды начинаешь и как проверяешь ответ прямым ходом.",
      "В незнакомой задаче объясни, что проверяешь перед каждой командой.",
    ],
    plan: informaticsPlan,
  },
  literature: {
    title: "От эпизода к образу",
    steps: [
      "Подкрепи вывод о поступке персонажа эпизодом.",
      "Свяжи поступок с его последствиями и покажи, какие детали это подтверждают.",
      "В незнакомом тексте найди строку, которая подтверждает твоё объяснение образа.",
    ],
    plan: literaturePlan,
  },
} as const;

export type SupervisedCourseSubject = keyof typeof supervisedCourseRoutes;

export function isSupervisedCourseSubject(
  value: unknown,
): value is SupervisedCourseSubject {
  return (
    typeof value === "string" && Object.hasOwn(supervisedCourseRoutes, value)
  );
}

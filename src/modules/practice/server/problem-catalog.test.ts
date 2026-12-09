import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./new-problem-modules", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("./new-problem-modules")>();
  const source = original.NEW_PROBLEM_DEFINITIONS[0];
  return {
    NEW_PROBLEM_DEFINITIONS: [
      ...original.NEW_PROBLEM_DEFINITIONS,
      {
        ...source,
        id: "two-hint-fixture",
        hints: [source.hints[0], source.hints[1]],
      } satisfies import("./problem-catalog").ProblemDefinition,
    ],
  };
});

import {
  ADAPTIVE_TRANSFER_PROBLEM_ID,
  PARROTS_TRANSFER_PROBLEM_ID,
  ENUMERATION_EXPLORATION_PROBLEM_ID,
  CURRENT_PRACTICE_PROBLEM_ID,
  assessReasoningCheckpointOption,
  getLearnerSafePracticeProblem,
  getProblemDefinition,
  getRevealedReasoningCheckpoint,
  PRACTICE_SESSION_PROBLEM_IDS,
  PACK_A_PROBLEM_IDS,
  PACK_B_PROBLEM_IDS,
  PACK_C_PROBLEM_IDS,
  getRevealedPracticeHint,
  getRevealedPracticeSolution,
} from "./problem-catalog";

const focusText =
  "Обрати внимание: место должно быть отмечено по обоим правилам одновременно.";
const strategyText =
  "Подумай, через сколько мест отметки по обоим правилам снова совпадут.";
const nextStepText =
  "Выпиши первые несколько мест, которые отмечены по обоим правилам. Затем продолжай тот же шаг, пока номер места не превысит 102.";
const solutionText =
  "Подходят места, номер которых делится и на 2, и на 3. Такие места идут через 6: 6, 12, 18, …, 102. Число 102 равно 6 × 17, значит, совпадающих мест 17. Ответ: 17.";
const sockProblemId = "guaranteed-sock-pair";
const sockStatement =
  "В пакете лежат 4 красных, 3 синих и 5 жёлтых носков. Ровно три из них дырявые. Какое наименьшее число носков нужно достать не глядя, чтобы среди вынутых наверняка нашлись два целых носка одного цвета?";
const sockFocusText =
  "Обрати внимание на слово «наверняка»: нужная пара должна получиться при любом возможном наборе вынутых носков.";
const sockStrategyText =
  "Рассмотри самый неудачный случай: сколько носков можно вынуть и всё ещё остаться без двух целых носков одного цвета?";
const sockNextStepText =
  "Если нужной пары нет, целых носков каждого цвета может быть не больше одного. Учти ещё три дырявых носка и проверь, можно ли такой предельный набор действительно составить.";
const sockSolutionText =
  "Шесть носков ещё недостаточно: можно вынуть по два носка каждого цвета, причём по одному носку каждого цвета окажется дырявым. Тогда целых носков одного цвета будет не больше одного. Теперь рассмотрим семь вынутых носков. Если бы среди них не было двух целых носков одного цвета, то целых носков было бы не больше трёх — по одному каждого цвета. Дырявых носков всего три, значит, всего можно было бы вынуть не больше шести носков. Противоречие. Поэтому семь носков гарантируют нужную пару, а шесть — нет. Ответ: 7.";
const checkpointId = "guaranteed-sock-pair-guarantee-argument";
const checkpointOptions = [
  {
    id: "B",
    text: "В семи носках два обязательно одного цвета, ведь цветов всего три. Этого достаточно для нужной пары.",
  },
  {
    id: "A",
    text: "Без нужной пары выйдет до 3 целых носков, по одному каждого цвета, и до 3 дырявых. Это меньше 7.",
  },
  {
    id: "C",
    text: "Среди семи носков есть хотя бы четыре целых. Целых больше, чем цветов, значит, четыре носка одного цвета.",
  },
];

describe("practice problem catalog", () => {
  it("projects and exposes only the two authored hints for a two-hint problem", () => {
    const id = "two-hint-fixture";
    const source = getProblemDefinition(id);
    expect(getLearnerSafePracticeProblem(id).hints).toEqual(
      source.hints.map(({ id: hintId, level }) => ({ hintId, level })),
    );
    expect(source.hints).toHaveLength(2);
    expect(getRevealedPracticeHint(id, source.hints[1].id)).toEqual({
      hintId: source.hints[1].id,
      level: "strategy",
      text: source.hints[1].text,
    });
    expect(() => getRevealedPracticeHint(id, "missing-next-step")).toThrow();
  });
  it("varies the correct position and length while retaining all historical grades", () => {
    const problemIds = [
      sockProblemId,
      "table-impossible-sums",
      ADAPTIVE_TRANSFER_PROBLEM_ID,
      PARROTS_TRANSFER_PROBLEM_ID,
      ENUMERATION_EXPLORATION_PROBLEM_ID,
    ];

    const positions = new Set<number>();
    const lengthRanks = new Set<number>();
    for (const problemId of problemIds) {
      const checkpoint = getProblemDefinition(problemId).reasoningCheckpoint!;
      const { options } = getRevealedReasoningCheckpoint(
        problemId,
        checkpoint.id,
      );
      expect(options.map(({ id }) => id).sort()).toEqual(["A", "B", "C"]);
      const correct = options.find(({ id }) => id === "A")!;
      positions.add(options.indexOf(correct));
      lengthRanks.add(
        options.filter(({ text }) => text.length > correct.text.length).length,
      );
      for (const { id } of options) {
        expect(
          assessReasoningCheckpointOption(problemId, checkpoint.id, id),
        ).toEqual({ outcome: id === "A" ? "correct" : "incorrect" });
      }
    }
    expect(positions.size).toBe(3);
    expect(lengthRanks.size).toBe(3);
  });

  it("explains the maximal continuation and rules out every larger eight-digit number", () => {
    const { text } = getProblemDefinition("largest-valid-eight-digit").solution;
    for (const argument of [
      "После 85 выбираем 9: это самая большая цифра",
      "следующая цифра должна делиться на 4",
      "Из цифр 0, 4, 8 выбираем наибольшую — 8",
      "После 98 снова выбираем наибольшую допустимую цифру 5",
      "на первом месте, где оно отличается от 98598598",
      "все предыдущие цифры тогда совпадают",
      "наибольшую цифру, допустимую при этих предыдущих цифрах и условиях задачи",
      "Поэтому большего подходящего числа нет",
    ]) {
      expect(text).toContain(argument);
    }
  });
  it("keeps Pack C sourced, ordered, numeric, and protected", () => {
    expect(PACK_C_PROBLEM_IDS).toEqual([
      "largest-valid-eight-digit",
      "three-numbers-digit-sums",
      "mountain-plain-flights",
    ]);
    const expected = [
      ["Самое большое число", "2023/24", "school", 5, 2, 3, "98598598"],
      ["Три загадочных числа", "2020/21", "invitational", 6, 2, 11, "247"],
      ["Рейсы между городами", "2020/21", "invitational", 8, 3, 13, "81"],
    ] as const;
    PACK_C_PROBLEM_IDS.forEach((id, index) => {
      const definition = getProblemDefinition(id);
      const [
        title,
        academicYear,
        stage,
        problemNumber,
        taskPage,
        solutionPage,
        answer,
      ] = expected[index];
      expect(definition.title).toBe(title);
      expect(definition.provenance).toMatchObject({
        olympiad: "Всероссийская олимпиада школьников",
        subject: "mathematics",
        region: "Moscow",
        grade: 5,
        academicYear,
        stage,
        problemNumber,
        originalSource: { reference: "I", page: taskPage },
        officialSolution: { reference: "IS", page: solutionPage },
      });
      expect(definition.provenance).not.toHaveProperty("variant");
      if (definition.provenance.kind === "original")
        throw new Error("expected sourced fixture");
      expect(definition.assessment).toEqual({
        kind: "nonnegative-integer",
        expectedAnswer: answer,
      });
      expect(definition.reasoningCheckpoint).toBeUndefined();
      expect(definition.hints.map((hint) => hint.level)).toEqual([
        "focus",
        "strategy",
        "next-step",
      ]);
      definition.hints.forEach((hint) =>
        expect(getRevealedPracticeHint(id, hint.id).text).toBe(hint.text),
      );
      expect(getRevealedPracticeSolution(id, definition.solution.id).text).toBe(
        definition.solution.text,
      );
      expect(JSON.stringify(getLearnerSafePracticeProblem(id))).not.toContain(
        answer,
      );
      expect(JSON.stringify(getLearnerSafePracticeProblem(id))).not.toContain(
        definition.solution.text,
      );
    });
  });
  it("keeps Pack B in fixed order with sourced protected assessment and support", () => {
    expect(PACK_B_PROBLEM_IDS).toEqual([
      "truck-car-same-arrival",
      "knights-all-or-none",
      "boastful-fisherman-streak",
    ]);
    expect(getProblemDefinition("truck-car-same-arrival").statement).toContain(
      "из деревни по той же дороге с постоянной скоростью выехал автомобиль.",
    );
    const expected = [
      {
        title: "Одновременно в город",
        year: "2024/25",
        stage: "school",
        number: 7,
        taskPage: 2,
        solutionPage: 4,
        answer: "180",
        folder: "2024-25/school/math",
        solutionFile: "sol-math-5-sch-msk-24-25.pdf",
      },
      {
        title: "Рыцари и лжецы",
        year: "2024/25",
        stage: "invitational",
        number: 5,
        taskPage: 2,
        solutionPage: 3,
        answer: ["count-0", "count-5"],
        folder: "2024-25/prigl/math",
        solutionFile: "sol-math-5-prigl-msk-24-25.pdf",
      },
      {
        title: "Хвастливый рыбак",
        year: "2020/21",
        stage: "invitational",
        number: 8,
        taskPage: 3,
        solutionPage: 5,
        answer: "8",
        folder: "2020-21/prigl/math",
        solutionFile: "ans-math-5-prigl-msk-20-21.pdf",
      },
    ] as const;
    PACK_B_PROBLEM_IDS.forEach((id, index) => {
      const definition = getProblemDefinition(id);
      const learner = getLearnerSafePracticeProblem(id);
      const item = expected[index];
      expect(definition.title).toBe(item.title);
      expect(definition.provenance).toMatchObject({
        olympiad: "Всероссийская олимпиада школьников",
        subject: "mathematics",
        academicYear: item.year,
        stage: item.stage,
        region: "Moscow",
        grade: 5,
        problemNumber: item.number,
        originalSource: { reference: "I", page: item.taskPage },
        officialSolution: { reference: "IS", page: item.solutionPage },
      });
      expect(definition.provenance).not.toHaveProperty("variant");
      if (definition.provenance.kind === "original")
        throw new Error("expected sourced fixture");
      expect(definition.provenance.originalSource.url).toContain(item.folder);
      expect(definition.provenance.officialSolution.url).toContain(
        item.solutionFile,
      );
      expect(definition.reasoningCheckpoint).toBeUndefined();
      expect(definition.assessment.kind).toBe(
        index === 1 ? "multiple-choice-set" : "nonnegative-integer",
      );
      expect(
        definition.assessment.kind === "multiple-choice-set"
          ? definition.assessment.expectedOptionIds
          : definition.assessment.expectedAnswer,
      ).toEqual(item.answer);
      expect(definition.hints.map((hint) => hint.level)).toEqual([
        "focus",
        "strategy",
        "next-step",
      ]);
      definition.hints.forEach((hint) =>
        expect(getRevealedPracticeHint(id, hint.id).text).toBe(hint.text),
      );
      expect(getRevealedPracticeSolution(id, definition.solution.id).text).toBe(
        definition.solution.text,
      );
      expect(JSON.stringify(learner)).not.toContain(definition.solution.text);
      expect(JSON.stringify(learner)).not.toContain(
        JSON.stringify(item.answer),
      );
    });
    expect(
      getProblemDefinition(PACK_B_PROBLEM_IDS[1]).assessment,
    ).toMatchObject({
      options: [
        { id: "count-0", label: "0" },
        { id: "count-1", label: "1" },
        { id: "count-2", label: "2" },
        { id: "count-3", label: "3" },
        { id: "count-4", label: "4" },
        { id: "count-5", label: "5" },
      ],
    });
  });
  it("keeps Pack A in its fixed order with protected answers and three protected support levels", () => {
    expect(PACK_A_PROBLEM_IDS).toEqual([
      "granddaughters-first",
      "cutout-area-ratio",
      "domino-placements",
    ]);
    const titles = [
      "Кто пришёл первым?",
      "Вырезанная фигура",
      "Сколько прямоугольников?",
    ];
    const numbers = [3, 4, 7];
    const taskPages = [2, 3, 5];
    const solutionPages = [2, 3, 6];
    const answers = [["bella"], "138", "15"];
    const hints = [
      [
        "Начни с тех, кто точно не мог прийти первым.",
        "Используй каждое условие как причину исключить кандидата.",
        "Аня позже Беллы, поэтому Аня не первая. Галя и Даша позже Вали, поэтому они тоже не первые. Валя по условию не первая. Кто остаётся?",
      ],
      [
        "Если сторона квадрата уменьшается в 2 раза, подумай, во сколько раз уменьшается его площадь.",
        "Сравни площадь одного маленького квадрата с площадью одного большого. Затем учти, что и тех и других по пять.",
        "Площадь маленького квадрата составляет 1/4 площади большого. Значит, вся вырезанная часть составляет 1/4 исходной площади, а оставшаяся — 3/4.",
      ],
      [
        "Прямоугольник 1 × 2 можно расположить двумя способами: горизонтально и вертикально. Посчитай их отдельно.",
        "Если считать, что есть 10 столбцов и n строк, сколько горизонтальных положений есть в одной строке? А сколько вертикальных — в одном столбце?",
        "Горизонтальных способов: 9n. Вертикальных: 10(n − 1). Их сумма равна 275.",
      ],
    ];
    const solutions = [
      "Аня не могла быть первой, потому что пришла позже Беллы. Галя и Даша не могли быть первыми, потому что Валя пришла раньше каждой из них. Валя по условию тоже не была первой. Остаётся только Белла. Ответ: Белла.",
      "Если сторона маленького квадрата в 2 раза меньше, его площадь в 4 раза меньше площади большого квадрата. Больших и маленьких квадратов одинаковое количество — по 5, поэтому площадь вырезанной части составляет четверть площади исходной фигуры. Значит, оставшаяся часть в 3 раза больше вырезанной: 46 × 3 = 138. Ответ: 138.",
      "В каждой из n строк горизонтальный прямоугольник 1 × 2 можно поставить в 9 положениях, поэтому горизонтальных способов 9n. В каждом из 10 столбцов вертикальных положений n − 1, поэтому их 10(n − 1). Получаем 9n + 10(n − 1) = 275. Тогда 19n − 10 = 275, 19n = 285, n = 15. Ответ: 15.",
    ];
    PACK_A_PROBLEM_IDS.forEach((id, index) => {
      const definition = getProblemDefinition(id);
      const learner = getLearnerSafePracticeProblem(id);
      expect(definition.title).toBe(titles[index]);
      expect(definition.provenance).toMatchObject({
        olympiad: "Всероссийская олимпиада школьников",
        subject: "mathematics",
        academicYear: "2025/26",
        stage: "invitational",
        region: "Moscow",
        grade: 5,
        variant: 1,
        problemNumber: numbers[index],
        originalSource: {
          reference: "I",
          page: taskPages[index],
          url: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2025-26/prigl/math/tasks-math-5-prigl-msk-25-26.pdf",
        },
        officialSolution: {
          reference: "IS",
          page: solutionPages[index],
          url: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2025-26/prigl/math/sol-math-5-prigl-msk-25-26.pdf",
        },
      });
      expect(definition.reasoningCheckpoint).toBeUndefined();
      expect(definition.assessment.kind).toBe(
        index === 0 ? "multiple-choice-set" : "nonnegative-integer",
      );
      expect(
        definition.assessment.kind === "multiple-choice-set"
          ? definition.assessment.expectedOptionIds
          : definition.assessment.expectedAnswer,
      ).toEqual(answers[index]);
      expect(definition.hints.map((hint) => hint.text)).toEqual(hints[index]);
      definition.hints.forEach((hint) =>
        expect(getRevealedPracticeHint(id, hint.id).text).toBe(hint.text),
      );
      expect(getRevealedPracticeSolution(id, definition.solution.id).text).toBe(
        solutions[index],
      );
      expect(JSON.stringify(learner)).not.toContain(solutions[index]);
      expect(JSON.stringify(learner)).not.toContain(
        JSON.stringify(answers[index]),
      );
    });
    expect(
      getLearnerSafePracticeProblem(PACK_A_PROBLEM_IDS[0]).response,
    ).toEqual({
      kind: "multiple-choice-set",
      instruction: "Выбери один вариант.",
      options: [
        { id: "anya", label: "Аня" },
        { id: "bella", label: "Белла" },
        { id: "valya", label: "Валя" },
        { id: "galya", label: "Галя" },
        { id: "dasha", label: "Даша" },
      ],
    });
  });
  it("keeps parrots outside core with protected answer and canonical checkpoint", () => {
    const problem = getProblemDefinition(PARROTS_TRANSFER_PROBLEM_ID);
    expect(PRACTICE_SESSION_PROBLEM_IDS).not.toContain(
      PARROTS_TRANSFER_PROBLEM_ID,
    );
    expect(problem).toMatchObject({
      title: "Попугаи в зоопарке",
      provenance: {
        academicYear: "2020/21",
        stage: "invitational",
        region: "Moscow",
        problemNumber: 6,
        originalSource: { page: 2 },
        officialSolution: { page: 4 },
      },
      assessment: { kind: "nonnegative-integer", expectedAnswer: "19" },
      solution: {
        id: "parrots-guaranteed-colors-full-solution",
        kind: "training-adaptation",
      },
    });
    expect(
      problem.reasoningCheckpoint?.options.map((option) => option.id),
    ).toEqual(["A", "B", "C"]);
    expect(
      assessReasoningCheckpointOption(
        PARROTS_TRANSFER_PROBLEM_ID,
        problem.reasoningCheckpoint!.id,
        "A",
      ),
    ).toEqual({ outcome: "correct" });
    expect(
      assessReasoningCheckpointOption(
        PARROTS_TRANSFER_PROBLEM_ID,
        problem.reasoningCheckpoint!.id,
        "B",
      ),
    ).toEqual({ outcome: "incorrect" });
    expect(
      assessReasoningCheckpointOption(
        PARROTS_TRANSFER_PROBLEM_ID,
        problem.reasoningCheckpoint!.id,
        "C",
      ),
    ).toEqual({ outcome: "incorrect" });
    const learner = getLearnerSafePracticeProblem(PARROTS_TRANSFER_PROBLEM_ID);
    expect(JSON.stringify(learner)).not.toContain("expectedAnswer");
    expect(JSON.stringify(learner)).not.toContain("Если бы не-красных");
  });
  it("keeps the school-stage transfer problem outside the fixed core and protects its answer", () => {
    const problem = getProblemDefinition(ADAPTIVE_TRANSFER_PROBLEM_ID);
    expect(PRACTICE_SESSION_PROBLEM_IDS).toEqual([
      "coinciding-seats",
      "guaranteed-sock-pair",
      "table-impossible-sums",
    ]);
    expect(problem.provenance).toMatchObject({
      academicYear: "2024/25",
      stage: "school",
      problemNumber: 1,
    });
    expect(problem.provenance).not.toHaveProperty("variant");
    if (problem.provenance.kind === "original")
      throw new Error("expected sourced fixture");
    expect(problem.provenance.originalSource.url).toContain(
      "tasks-math-5-sch-msk-24-25.pdf",
    );
    expect(problem.provenance.officialSolution.url).toContain(
      "sol-math-5-sch-msk-24-25.pdf",
    );
    expect(problem.assessment).toEqual({
      kind: "nonnegative-integer",
      expectedAnswer: "2",
    });
    expect(problem.solution).toMatchObject({
      id: "brothers-ages-products-full-solution",
      kind: "training-adaptation",
    });
    const learner = getLearnerSafePracticeProblem(ADAPTIVE_TRANSFER_PROBLEM_ID);
    expect(learner.response.kind).toBe("short-numeric");
    expect(JSON.stringify(learner)).not.toContain("expectedAnswer");
    expect(JSON.stringify(learner)).not.toContain(
      "Тогда три разных натуральных возраста",
    );
    expect(
      assessReasoningCheckpointOption(
        ADAPTIVE_TRANSFER_PROBLEM_ID,
        problem.reasoningCheckpoint!.id,
        "A",
      ),
    ).toEqual({ outcome: "correct" });
    expect(
      assessReasoningCheckpointOption(
        ADAPTIVE_TRANSFER_PROBLEM_ID,
        problem.reasoningCheckpoint!.id,
        "B",
      ),
    ).toEqual({ outcome: "incorrect" });
  });
  it("resolves the current problem by stable product ID", () => {
    expect(getProblemDefinition(CURRENT_PRACTICE_PROBLEM_ID)).toMatchObject({
      id: "coinciding-seats",
      grade: 5,
      subject: "mathematics",
      assessment: {
        kind: "nonnegative-integer",
        expectedAnswer: "17",
      },
    });
  });

  it("fails explicitly for an unknown product ID", () => {
    expect(() => getProblemDefinition("missing-problem")).toThrow(
      "Unknown practice problem: missing-problem",
    );
    expect(() => getProblemDefinition("toString")).toThrow(
      "Unknown practice problem: toString",
    );
  });

  it("retains the established I-01 source provenance", () => {
    expect(
      getProblemDefinition(CURRENT_PRACTICE_PROBLEM_ID).provenance,
    ).toEqual({
      olympiad: "Всероссийская олимпиада школьников",
      subject: "mathematics",
      academicYear: "2025/26",
      stage: "invitational",
      region: "Moscow",
      sourceArchive: "vos.olimpiada.ru",
      grade: 5,
      problemNumber: 1,
      variant: 1,
      originalSource: {
        reference: "I",
        url: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2025-26/prigl/math/tasks-math-5-prigl-msk-25-26.pdf",
        page: 1,
      },
      officialSolution: {
        reference: "IS",
        url: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2025-26/prigl/math/sol-math-5-prigl-msk-25-26.pdf",
        page: 1,
      },
    });
  });

  it("preserves the reviewed focus and strategy hints before next-step", () => {
    expect(getProblemDefinition(CURRENT_PRACTICE_PROBLEM_ID).hints).toEqual([
      {
        id: "coinciding-seats-focus-simultaneous-rules",
        level: "focus",
        text: focusText,
      },
      {
        id: "coinciding-seats-strategy-repeat-interval",
        level: "strategy",
        text: strategyText,
      },
      {
        id: "coinciding-seats-next-step-list-common-seats",
        level: "next-step",
        text: nextStepText,
      },
    ]);
  });

  it("keeps next-step learner text bounded", () => {
    expect(nextStepText).not.toMatch(/\b(?:6|17)\b/);
  });

  it("stores the approved full solution as a training adaptation", () => {
    expect(getProblemDefinition(CURRENT_PRACTICE_PROBLEM_ID).solution).toEqual({
      id: "coinciding-seats-full-solution",
      kind: "training-adaptation",
      text: solutionText,
    });
  });

  it("keeps the training solution separate from official provenance", () => {
    const problem = getProblemDefinition(CURRENT_PRACTICE_PROBLEM_ID);

    expect(problem.solution.kind).toBe("training-adaptation");
    expect(problem.solution).not.toHaveProperty("reference");
    expect(problem.solution).not.toHaveProperty("url");
    expect(problem.provenance.officialSolution).toEqual({
      reference: "IS",
      url: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2025-26/prigl/math/sol-math-5-prigl-msk-25-26.pdf",
      page: 1,
    });
  });

  it("resolves the audited sock problem with exact content and provenance", () => {
    expect(getProblemDefinition(sockProblemId)).toEqual({
      id: sockProblemId,
      grade: 5,
      subject: "mathematics",
      title: "Носки в пакете",
      statement: sockStatement,
      provenance: {
        olympiad: "Всероссийская олимпиада школьников",
        subject: "mathematics",
        academicYear: "2025/26",
        stage: "invitational",
        region: "Moscow",
        sourceArchive: "vos.olimpiada.ru",
        grade: 5,
        problemNumber: 5,
        variant: 1,
        originalSource: {
          reference: "I",
          url: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2025-26/prigl/math/tasks-math-5-prigl-msk-25-26.pdf",
          page: 4,
        },
        officialSolution: {
          reference: "IS",
          url: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2025-26/prigl/math/sol-math-5-prigl-msk-25-26.pdf",
          page: 4,
        },
      },
      assessment: {
        kind: "nonnegative-integer",
        expectedAnswer: "7",
      },
      hints: [
        {
          id: "guaranteed-sock-pair-focus-guarantee",
          level: "focus",
          text: sockFocusText,
        },
        {
          id: "guaranteed-sock-pair-strategy-worst-case",
          level: "strategy",
          text: sockStrategyText,
        },
        {
          id: "guaranteed-sock-pair-next-step-bound-without-pair",
          level: "next-step",
          text: sockNextStepText,
        },
      ],
      solution: {
        id: "guaranteed-sock-pair-full-solution",
        kind: "training-adaptation",
        text: sockSolutionText,
      },
      reasoningCheckpoint: {
        id: checkpointId,
        heading: "Проверь рассуждение",
        question: "Почему 7 носков уже гарантируют нужную пару?",
        options: [
          checkpointOptions[1],
          checkpointOptions[0],
          checkpointOptions[2],
        ],
        correctOptionId: "A",
        displayOptionIds: ["B", "A", "C"],
      },
    });
  });

  it("defines the fixed production session order", () => {
    expect(PRACTICE_SESSION_PROBLEM_IDS).toEqual([
      "coinciding-seats",
      "guaranteed-sock-pair",
      "table-impossible-sums",
    ]);
  });

  it("reveals only the sock checkpoint and assesses each option on the server", () => {
    expect(
      getProblemDefinition(CURRENT_PRACTICE_PROBLEM_ID),
    ).not.toHaveProperty("reasoningCheckpoint");
    expect(getRevealedReasoningCheckpoint(sockProblemId, checkpointId)).toEqual(
      {
        checkpointId,
        heading: "Проверь рассуждение",
        question: "Почему 7 носков уже гарантируют нужную пару?",
        options: checkpointOptions,
      },
    );
    expect(
      getRevealedReasoningCheckpoint(sockProblemId, checkpointId),
    ).not.toHaveProperty("correctOptionId");
    expect(
      assessReasoningCheckpointOption(sockProblemId, checkpointId, "A"),
    ).toEqual({ outcome: "correct" });
    expect(
      assessReasoningCheckpointOption(sockProblemId, checkpointId, "B"),
    ).toEqual({ outcome: "incorrect" });
    expect(
      assessReasoningCheckpointOption(sockProblemId, checkpointId, "C"),
    ).toEqual({ outcome: "incorrect" });
    expect(() =>
      getRevealedReasoningCheckpoint(CURRENT_PRACTICE_PROBLEM_ID, checkpointId),
    ).toThrow();
    expect(() =>
      assessReasoningCheckpointOption(sockProblemId, checkpointId, "D"),
    ).toThrow();
  });
});

describe("learner-safe practice problem projection", () => {
  it("projects table choices without the protected expected set or checkpoint answer", () => {
    const projection = getLearnerSafePracticeProblem("table-impossible-sums");
    expect(projection.response).toEqual({
      kind: "multiple-choice-set",
      options: [
        { id: "sum-20", label: "20" },
        { id: "sum-21", label: "21" },
        { id: "sum-23", label: "23" },
        { id: "sum-25", label: "25" },
        { id: "sum-26", label: "26" },
      ],
    });
    expect(projection.reasoningCheckpoint).toEqual({
      checkpointId: "table-impossible-sums-impossibility-argument",
    });
    const serialized = JSON.stringify(projection);
    expect(serialized).not.toContain("expectedOptionIds");
    expect(serialized).not.toContain("correctOptionId");
    expect(serialized).not.toContain("training-adaptation");
    expect(serialized).not.toContain("provenance");
    expect(serialized).not.toContain("Минимальная сумма");
    expect(
      getProblemDefinition("table-impossible-sums").provenance,
    ).toMatchObject({
      problemNumber: 8,
      originalSource: { page: 5 },
      officialSolution: { page: 7 },
    });
  });

  it("contains only the learner data required by the current UI", () => {
    expect(getLearnerSafePracticeProblem(CURRENT_PRACTICE_PROBLEM_ID)).toEqual({
      problemId: "coinciding-seats",
      title: "Совпадающие места",
      statement:
        "В зале 102 места, пронумерованных от 1 до 102. Для одной группы отмечают каждое второе место, а для другой — каждое третье. Сколько мест окажутся отмечены для обеих групп?",
      response: { kind: "short-numeric" },
      hints: [
        {
          hintId: "coinciding-seats-focus-simultaneous-rules",
          level: "focus",
        },
        {
          hintId: "coinciding-seats-strategy-repeat-interval",
          level: "strategy",
        },
        {
          hintId: "coinciding-seats-next-step-list-common-seats",
          level: "next-step",
        },
      ],
      solution: {
        solutionId: "coinciding-seats-full-solution",
      },
    });
  });

  it("does not serialize protected assessment, provenance, or support text", () => {
    const projection = getLearnerSafePracticeProblem(
      CURRENT_PRACTICE_PROBLEM_ID,
    );
    const serialized = JSON.stringify(projection);

    expect(Object.keys(projection)).toEqual([
      "problemId",
      "title",
      "statement",
      "response",
      "hints",
      "solution",
    ]);
    expect(serialized).not.toContain("assessment");
    expect(serialized).not.toContain("expectedAnswer");
    expect(serialized).not.toContain('"17"');
    expect(serialized).not.toContain("provenance");
    expect(serialized).not.toContain(focusText);
    expect(serialized).not.toContain(strategyText);
    expect(serialized).not.toContain(nextStepText);
    expect(serialized).not.toContain(solutionText);
    expect(serialized).not.toContain("training-adaptation");
  });

  it("projects only learner-safe sock problem data", () => {
    const projection = getLearnerSafePracticeProblem(sockProblemId);
    const serialized = JSON.stringify(projection);

    expect(projection).toEqual({
      problemId: sockProblemId,
      title: "Носки в пакете",
      statement: sockStatement,
      response: { kind: "short-numeric" },
      hints: [
        {
          hintId: "guaranteed-sock-pair-focus-guarantee",
          level: "focus",
        },
        {
          hintId: "guaranteed-sock-pair-strategy-worst-case",
          level: "strategy",
        },
        {
          hintId: "guaranteed-sock-pair-next-step-bound-without-pair",
          level: "next-step",
        },
      ],
      solution: { solutionId: "guaranteed-sock-pair-full-solution" },
      reasoningCheckpoint: { checkpointId },
    });
    expect(serialized).not.toContain("assessment");
    expect(serialized).not.toContain("expectedAnswer");
    expect(serialized).not.toContain(sockFocusText);
    expect(serialized).not.toContain(sockStrategyText);
    expect(serialized).not.toContain(sockNextStepText);
    expect(serialized).not.toContain(sockSolutionText);
    expect(serialized).not.toContain("training-adaptation");
    expect(serialized).not.toContain("provenance");
    expect(serialized).not.toContain("Почему 7 носков");
    expect(serialized).not.toContain("Если нужной пары нет");
    expect(serialized).not.toContain("correctOptionId");
    expect(serialized).not.toContain('"options"');
  });

  it("keeps pages content and canonical assessment server-only", () => {
    const id = ENUMERATION_EXPLORATION_PROBLEM_ID;
    const problem = getProblemDefinition(id);
    expect(PRACTICE_SESSION_PROBLEM_IDS).not.toContain(id);
    expect(problem).toMatchObject({
      title: "Страницы без цифры 1",
      statement:
        "У Оли тетрадь на 100 страниц. Она нумерует страницы по порядку, но пропускает все числа, в записи которых есть цифра 1. Поэтому первая страница получает номер 2, вторая — 3, …, восьмая — 9, девятая — 20. Какой номер будет у 100-й страницы?",
      provenance: {
        olympiad: "Всероссийская олимпиада школьников",
        subject: "mathematics",
        academicYear: "2024/25",
        stage: "school",
        region: "Moscow",
        grade: 5,
        problemNumber: 4,
        originalSource: {
          page: 2,
          url: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2024-25/school/math/tasks-math-5-sch-msk-24-25.pdf",
        },
        officialSolution: {
          page: 3,
          url: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2024-25/school/math/sol-math-5-sch-msk-24-25.pdf",
        },
      },
      assessment: { kind: "nonnegative-integer", expectedAnswer: "232" },
      hints: [
        {
          level: "focus",
          text: "Число без цифры 1 ещё не обязательно нужный номер: нужно доказать, сколько допустимых номеров идёт до него. Как считать их по порядку, не теряя место?",
        },
        {
          level: "strategy",
          text: "Сначала посчитай однозначные и двузначные номера без цифры 1. Для двузначного числа отдельно выбери десятки и единицы. Затем переходи к трёхзначным по сотням и десяткам, пропуская целиком запрещённые блоки.",
        },
        {
          level: "next-step",
          text: "В десятках двузначного номера допустимы цифры 2–9, а в единицах — ещё и 0. Посчитай все такие пары и добавь однозначные номера. Дальше веди нарастающий итог для блоков 200–209, 210–219, 220–229 и следующих: какие блоки или отдельные числа нужно пропустить?",
        },
      ],
      solution: { kind: "training-adaptation" },
      reasoningCheckpoint: {
        id: "pages-without-digit-one-complete-enumeration",
        correctOptionId: "A",
      },
    });
    expect(problem.solution.text).toContain("230 — 99-й");
    expect(
      getRevealedReasoningCheckpoint(id, problem.reasoningCheckpoint!.id),
    ).toMatchObject({
      heading: "Проверь рассуждение",
      question:
        "Какой способ действительно доказывает, что найденный номер — именно 100-й подходящий, а в подсчёте ничего не пропущено и не посчитано дважды?",
      options: [
        {
          id: "C",
          text: "Проверить, что в найденном номере цифры 1 нет, а в предыдущем числе она есть. По этим двум номерам определить место ответа.",
        },
        {
          id: "B",
          text: "Проверить номера без цифры 1 в начале списка и рядом с ответом. По этим двум участкам судить обо всём подсчёте.",
        },
        {
          id: "A",
          text: "Проверить, что в ответе нет 1. Разбить номера до ответа на блоки без пересечений и найти ровно 99 номеров без цифры 1.",
        },
      ],
    });
    expect(
      assessReasoningCheckpointOption(id, problem.reasoningCheckpoint!.id, "A"),
    ).toEqual({ outcome: "correct" });
    expect(
      assessReasoningCheckpointOption(id, problem.reasoningCheckpoint!.id, "B"),
    ).toEqual({ outcome: "incorrect" });
    const safe = JSON.stringify(getLearnerSafePracticeProblem(id));
    expect(safe).not.toContain("232");
    expect(safe).not.toContain("Разбей подходящие номера");
    expect(safe).not.toContain("непересекающиеся блоки");
  });
});

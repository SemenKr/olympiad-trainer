import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../app/practice/checkpoint-feedback-actions", () => ({
  readCheckpointFeedback: vi.fn(),
  revealCheckpointReinforcementSolution: vi.fn(),
}));
vi.mock("../../../app/practice/knowledge-support-actions", () => ({
  readKnowledgeSupport: vi.fn(async () => null),
  readKnowledgeSupportEligibility: vi.fn(async () => false),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/app/practice/actions", () => ({
  revealPracticeHint: vi.fn(),
  revealPracticeSolution: vi.fn(),
  submitPracticeAnswer: vi.fn(),
}));
vi.mock("../../../app/progress/actions", () => ({
  importBrowserProgressEvidence: vi.fn(async () => {}),
  persistPracticeFinishEvidence: vi.fn(async () => {}),
}));

import { revealPracticeSolution } from "@/app/practice/actions";
import { NoNextPracticeSurface } from "./no-next-practice-surface";

import {
  PracticeFinishPrompt,
  PracticeHintRevealError,
  PracticeSession,
  PracticeSolutionRevealError,
} from "./practice-session";

const problems = [
  {
    problemId: "coinciding-seats",
    title: "Совпадающие места",
    statement: "Learner statement 1",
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
    solution: { solutionId: "coinciding-seats-full-solution" },
  },
  {
    problemId: "guaranteed-sock-pair",
    title: "Носки в пакете",
    statement: "Learner statement 2",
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
  },
  {
    problemId: "table-impossible-sums",
    title: "Невозможные суммы",
    statement: "Learner statement 3",
    response: {
      kind: "multiple-choice-set",
      options: [{ id: "sum-20", label: "20" }],
    },
    hints: [
      { hintId: "table-impossible-sums-focus-constraints", level: "focus" },
      { hintId: "table-impossible-sums-strategy-minimum", level: "strategy" },
      { hintId: "table-impossible-sums-next-step-fives", level: "next-step" },
    ],
    solution: { solutionId: "table-impossible-sums-full-solution" },
  },
] as const;

describe("Practice finish prompt", () => {
  it("makes the final completion action explicit in the task flow", () => {
    const markup = renderToStaticMarkup(
      <PracticeFinishPrompt disabled={false} onFinish={vi.fn()} />,
    );

    expect(markup).toContain(
      "Готово с этой задачей. Можно завершить тренировку и посмотреть итоги.",
    );
    expect(markup).toContain("Завершить тренировку");
    expect(markup).not.toContain('disabled=""');
  });
});

describe("PracticeSession hint reveal error", () => {
  it("renders a visible, accessibly announced retry message", () => {
    const markup = renderToStaticMarkup(<PracticeHintRevealError />);

    expect(markup).toContain('role="alert"');
    expect(markup).toContain('aria-atomic="true"');
    expect(markup).toContain("Не удалось открыть подсказку. Попробуй ещё раз.");
  });
});

describe("PracticeSession solution reveal", () => {
  it("renders a visible, accessibly announced retry message", () => {
    const markup = renderToStaticMarkup(<PracticeSolutionRevealError />);

    expect(markup).toContain('role="alert"');
    expect(markup).toContain('aria-atomic="true"');
    expect(markup).toContain("Не удалось открыть решение. Попробуй ещё раз.");
  });

  it("gates the episode until browser storage has been checked", () => {
    const markup = renderToStaticMarkup(
      <PracticeSession problems={problems} />,
    );

    expect(markup).toContain("Загружаем тренировку");
    expect(markup).toContain('aria-busy="true"');
    expect(markup).not.toContain("Совпадающие места");
    expect(markup).not.toContain("Learner statement 1");
    expect(markup).not.toContain("Носки в пакете");
    expect(markup).not.toContain("Learner statement 2");
    expect(markup).not.toContain("Показать решение");
    expect(markup).not.toContain("Следующая задача");
    expect(markup).not.toContain("Пропустить задачу");
    expect(markup).not.toContain("Решение открыто");
    expect(markup).not.toContain("6 × 17");
    expect(revealPracticeSolution).not.toHaveBeenCalled();
  });

  it("does not expose the next task until the active saved task has been restored", () => {
    const markup = renderToStaticMarkup(
      <PracticeSession problems={problems} />,
    );

    expect(markup).toContain('role="status"');
    expect(markup).toContain("Загружаем тренировку");
    expect(markup).not.toContain("Следующая задача");
  });
});

describe("Practice no-next surface", () => {
  it.each([
    ["outcome-unknown", "Они уже могли сохраниться"],
    ["reconciliation-pending", "Итоги сохранены"],
    ["blocked", "Не удалось подтвердить завершение"],
  ] as const)(
    "announces %s without claiming the Finish was not saved",
    (outcome, message) => {
      const markup = renderToStaticMarkup(
        <NoNextPracticeSurface
          onFinish={vi.fn()}
          onPause={vi.fn()}
          storageError
          finishOutcome={outcome}
        />,
      );
      expect(markup).toContain('role="alert"');
      expect(markup).toContain(message);
      expect(markup).not.toContain("Не удалось сохранить тренировку");
      expect(markup).toContain("ещё раз");
    },
  );
  it("offers explicit Finish and Home without an active answer or reveal control", () => {
    const markup = renderToStaticMarkup(
      <NoNextPracticeSurface
        onFinish={vi.fn()}
        onPause={vi.fn()}
        storageError={false}
      />,
    );

    expect(markup).toContain("Сейчас больше нет задач в этой тренировке.");
    const descriptionId = markup.match(
      /<h1[^>]*aria-describedby="([^"]+)"/,
    )?.[1];
    expect(descriptionId).toBeDefined();
    expect(markup).toMatch(/<h1[^>]*tabindex="-1"/);
    expect(markup).toContain(`<p id="${descriptionId}">`);
    expect(markup).toContain("Завершить тренировку");
    expect(markup).toContain("На главную");
    expect(markup).not.toContain("Ответ на задачу");
    expect(markup).not.toContain("Подсказка");
    expect(markup).not.toContain("Показать решение");
    expect(markup).not.toContain("Пропустить задачу");
  });
});

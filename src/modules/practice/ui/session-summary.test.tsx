import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type {
  PracticeHintExposure,
  PracticeSolutionExposure,
  PracticeSummary,
} from "../application/practice-state";
import { SOCK_REASONING_CHECKPOINT_ID } from "../application/reasoning-checkpoint";
import { LEARNING_PATH_V1 } from "../application/learning-path";
import { SessionSummary } from "./session-summary";

const problemTitle = "Совпадающие места";

function renderSummary(
  outcome: PracticeSummary["outcome"],
  hintExposures: readonly PracticeHintExposure[] = [],
  solutionExposure: PracticeSolutionExposure | null = null,
): string {
  return renderToStaticMarkup(
    <SessionSummary
      results={[
        {
          problemId: "coinciding-seats",
          problemTitle,
          summary: {
            outcome,
            validSubmissionCount: 0,
            hintExposures,
            solutionExposure,
          },
        },
      ]}
    />,
  );
}

describe("SessionSummary", () => {
  it("continues a completed Pack along Learning Path without mastery claims", () => {
    const packA = [
      "granddaughters-first",
      "cutout-area-ratio",
      "domino-placements",
    ];
    const markup = renderToStaticMarkup(
      <SessionSummary
        mode="pack"
        completedPackIds={["pack-a"]}
        results={packA.map((problemId) => ({
          problemId,
          problemTitle: problemId,
          summary: {
            outcome: "no-valid-submissions" as const,
            validSubmissionCount: 0,
            hintExposures: [],
            solutionExposure: null,
          },
        }))}
      />,
    );
    expect(markup).toContain("Следующий ориентир пути");
    expect(markup).toContain("Считаем и сравниваем");
    expect(markup).toContain('href="/practice/pack?pack=pack-j"');
    expect(markup).toContain("Продолжить путь");
    expect(markup).not.toMatch(/освоен|готов к следующему уровню/i);
  });

  it("offers the pack chooser when every Mathematics path pack has a recorded Finish", () => {
    const markup = renderToStaticMarkup(
      <SessionSummary
        mode="pack"
        completedPackIds={LEARNING_PATH_V1.map(({ packId }) => packId)}
        results={[
          "granddaughters-first",
          "cutout-area-ratio",
          "domino-placements",
        ].map((problemId) => ({
          problemId,
          problemTitle: problemId,
          summary: {
            outcome: "no-valid-submissions",
            validSubmissionCount: 0,
            hintExposures: [],
            solutionExposure: null,
          },
        }))}
      />,
    );
    expect(markup).toContain('href="/practice/choose">Выбрать тренировку</a>');
    expect(markup).not.toContain("Продолжить путь");
  });

  it.each(["core", "transfer", "exploration", "review"] as const)(
    "never advances the path for %s mode",
    (mode) => {
      const markup = renderToStaticMarkup(
        <SessionSummary
          mode={mode}
          completedPackIds={["pack-a"]}
          results={[
            "granddaughters-first",
            "cutout-area-ratio",
            "domino-placements",
          ].map((problemId) => ({
            problemId,
            problemTitle: problemId,
            summary: {
              outcome: "no-valid-submissions" as const,
              validSubmissionCount: 0,
              hintExposures: [],
              solutionExposure: null,
            },
          }))}
        />,
      );
      expect(markup).not.toContain("Продолжить путь");
      expect(markup).toContain("На главную");
    },
  );

  it("does not infer a Pack Finish from an unknown pre-v1 receipt", () => {
    const markup = renderToStaticMarkup(
      <SessionSummary
        mode="pack"
        completedPackIds={[]}
        results={[
          "granddaughters-first",
          "cutout-area-ratio",
          "domino-placements",
        ].map((problemId) => ({
          problemId,
          problemTitle: problemId,
          summary: {
            outcome: "no-valid-submissions" as const,
            validSubmissionCount: 0,
            hintExposures: [],
            solutionExposure: null,
          },
        }))}
      />,
    );
    expect(markup).not.toContain("Продолжить путь");
    expect(markup).toContain('href="/5/mathematics">К обзору курса</a>');
    expect(markup).toContain('href="/">Все курсы</a>');
  });

  it("encourages completion without presenting it as an ability claim", () => {
    const markup = renderSummary("incorrect-only");

    expect(markup).toContain(
      "Хорошая работа — ты завершил тренировку. Теперь можно спокойно посмотреть, что получилось и что осталось.",
    );
    expect(markup).toContain(
      "Здесь только факты об этой тренировке — не оценка твоих способностей.",
    );
  });

  it("shows bounded checkpoint interpretation separately from numeric success", () => {
    const result = {
      problemId: "guaranteed-sock-pair",
      problemTitle: "Носки в пакете",
      summary: {
        outcome: "eventually-correct" as const,
        validSubmissionCount: 1,
        hintExposures: [],
        solutionExposure: null,
      },
    };
    const observation = {
      checkpointId: SOCK_REASONING_CHECKPOINT_ID,
      selectedOptionId: "A" as const,
      outcome: "correct" as const,
      validSubmissionCountAtSubmit: 1,
    };
    const positive = renderToStaticMarkup(
      <SessionSummary
        reasoningInterpretation={{
          capability:
            "Обосновывать гарантированный результат при неблагоприятном выборе",
          learnerLabel: "Как гарантировать результат",
          progressGroup: "Начинаю разбираться",
          conclusion:
            "Ты сам верно выбрал объяснение, почему 7 носков уже гарантируют нужную пару. Пока рано сказать, сможешь ли ты сам построить такое доказательство в новой задаче.",
        }}
        results={[
          {
            ...result,
            reasoningCheckpointObservation: observation,
            firstCorrectSubmissionCount: 1,
          },
        ]}
      />,
    );
    expect(positive).toContain("Как гарантировать результат");
    expect(positive).toContain("Начинаю разбираться");
    expect(positive).toContain("Ты сам верно выбрал объяснение");
    expect(positive).toContain("Решено самостоятельно");
    const absent = renderToStaticMarkup(<SessionSummary results={[result]} />);
    const incorrect = renderToStaticMarkup(
      <SessionSummary
        results={[
          {
            ...result,
            reasoningCheckpointObservation: {
              ...observation,
              selectedOptionId: "B",
              outcome: "incorrect",
            },
            firstCorrectSubmissionCount: 1,
          },
        ]}
      />,
    );
    for (const markup of [absent, incorrect]) {
      expect(markup).toContain("Пока рано сказать");
      expect(markup).not.toContain("Начинаю разбираться");
      expect(markup).not.toContain("слаб");
    }
  });

  it("shows v1 level and badge celebration from immutable XP totals", () => {
    const markup = renderToStaticMarkup(
      <SessionSummary
        results={[
          {
            problemId: "coinciding-seats",
            problemTitle,
            summary: {
              outcome: "incorrect-only",
              validSubmissionCount: 1,
              hintExposures: [],
              solutionExposure: null,
            },
          },
        ]}
        reasoningInterpretation={{
          capability: "capability",
          learnerLabel: "Раздел способности",
          progressGroup: null,
          conclusion: "Вывод",
        }}
        journeyFinish={{
          earnedXp: 30,
          totalXp: 100,
          newlyReachedMilestone: "100 XP практики",
        }}
      />,
    );
    expect(markup).toContain("+30 XP");
    expect(markup).toContain("За эту тренировку");
    expect(markup).toContain("Всего 100 XP");
    expect(markup).toContain("Награда за путь");
    expect(markup).toContain("Новый уровень пути");
    expect(markup).toContain("Уровень пути 3");
    expect(markup).toContain("В ритме");
    expect(markup).toContain("Новая медаль");
    expect(markup).toContain("Первая сотня");
    expect(markup).not.toContain("Новая отметка пути");
    expect(markup.indexOf("Награда за путь")).toBeLessThan(
      markup.indexOf("Что осталось"),
    );
    expect(markup.indexOf("Награда за путь")).toBeLessThan(
      markup.indexOf(">К обзору курса<"),
    );
    const noReward = renderToStaticMarkup(
      <SessionSummary
        results={[]}
        journeyFinish={{
          earnedXp: 0,
          totalXp: 100,
          newlyReachedMilestone: null,
        }}
      />,
    );
    expect(noReward).toContain("0 XP");
    expect(noReward).toContain("Всего 100 XP");
    expect(noReward).not.toContain("Награда за путь");
  });

  describe.each([
    {
      plan: {
        version: 3,
        subject: "russian",
        problemIds: ["ru5-01", "ru5-06", "ru5-11"],
      },
      flag: "russianPracticeAvailable",
      progressLabel: "Прогресс по русскому языку",
    },
    {
      plan: {
        version: 4,
        subject: "informatics",
        problemIds: ["inf5-01", "inf5-07", "inf5-13"],
      },
      flag: "informaticsPracticeAvailable",
      progressLabel: "Прогресс по информатике",
    },
    {
      plan: {
        version: 5,
        subject: "literature",
        problemIds: ["lit5-01", "lit5-06", "lit5-29"],
      },
      flag: "literaturePracticeAvailable",
      progressLabel: "Прогресс по литературе",
    },
  ] as const)(
    "$plan.subject Summary navigation",
    ({ plan, flag, progressLabel }) => {
      it.each([true, false])(
        "routes progress and overview with admission %s",
        (available) => {
          const markup = renderToStaticMarkup(
            <SessionSummary
              results={[]}
              plan={{ ...plan, grade: 5, policy: 1 }}
              {...{ [flag]: available }}
            />,
          );
          const overviewHref = `/5/${plan.subject}`;
          const progressHref = available
            ? `${overviewHref}/progress`
            : `/progress?grade=5&amp;subject=${plan.subject}`;
          expect(markup).toContain(
            `href="${progressHref}">${progressLabel}</a>`,
          );
          expect(
            markup.includes(`href="${overviewHref}">К обзору курса</a>`),
          ).toBe(available);
          expect(markup).toContain('href="/">Все курсы</a>');
          expect(markup).not.toContain('href="/practice?');
        },
      );
    },
  );

  it("omits task results when there are no valid submissions", () => {
    const markup = renderSummary("no-valid-submissions");

    expect(markup).toContain("Тренировка завершена");
    expect(markup).toContain("Что осталось");
    expect(markup).toContain(
      "В этой тренировке по задаче не было проверенного ответа.",
    );
    expect(markup).not.toContain("Результаты задач");
  });

  it("omits task results when all valid attempts were incorrect", () => {
    const markup = renderSummary("incorrect-only");

    expect(markup).toContain(
      "Были проверенные попытки, но правильный ответ в этой тренировке не был получен.",
    );
    expect(markup).not.toContain("Результаты задач");
  });

  it("shows the current task as independently solved after a correct answer", () => {
    const markup = renderSummary("eventually-correct");

    expect(markup).toContain("Результаты задач");
    expect(markup).toContain("Решено самостоятельно");
    expect(markup).toContain(problemTitle);
  });

  it("shows supported success after a focus hint without a causal claim", () => {
    const markup = renderSummary("eventually-correct", [
      {
        hintId: "coinciding-seats-focus-simultaneous-rules",
        level: "focus",
        validSubmissionCountAtOpen: 0,
      },
    ]);

    expect(markup).toContain(
      "За эту тренировку ты решил одну задачу с подсказкой.",
    );
    expect(markup).toContain("Получилось с подсказкой");
    expect(markup).not.toContain("Решено самостоятельно");
    expect(markup).not.toContain("Подсказка помогла найти ход.");
  });

  it("keeps the same supported-success presentation after focus and strategy", () => {
    const markup = renderSummary("eventually-correct", [
      {
        hintId: "coinciding-seats-focus-simultaneous-rules",
        level: "focus",
        validSubmissionCountAtOpen: 0,
      },
      {
        hintId: "coinciding-seats-strategy-repeat-interval",
        level: "strategy",
        validSubmissionCountAtOpen: 0,
      },
    ]);

    expect(markup).toContain(
      "За эту тренировку ты решил одну задачу с подсказкой.",
    );
    expect(markup).toContain("Получилось с подсказкой");
    expect(markup).not.toContain("Решено самостоятельно");
    expect(markup).not.toContain("Подсказка помогла найти ход.");
    expect(markup).not.toContain("strategy");
  });

  it("keeps the same supported-success presentation after all three hints", () => {
    const markup = renderSummary("eventually-correct", [
      {
        hintId: "coinciding-seats-focus-simultaneous-rules",
        level: "focus",
        validSubmissionCountAtOpen: 0,
      },
      {
        hintId: "coinciding-seats-strategy-repeat-interval",
        level: "strategy",
        validSubmissionCountAtOpen: 0,
      },
      {
        hintId: "coinciding-seats-next-step-list-common-seats",
        level: "next-step",
        validSubmissionCountAtOpen: 0,
      },
    ]);

    expect(markup).toContain(
      "За эту тренировку ты решил одну задачу с подсказкой.",
    );
    expect(markup).toContain("Получилось с подсказкой");
    expect(markup).not.toContain("Решено самостоятельно");
    expect(markup).not.toContain("Подсказка помогла найти ход.");
    expect(markup).not.toContain("next-step");
  });

  it("keeps incorrect-only without a task outcome after all hints", () => {
    const markup = renderSummary("incorrect-only", [
      {
        hintId: "coinciding-seats-focus-simultaneous-rules",
        level: "focus",
        validSubmissionCountAtOpen: 0,
      },
      {
        hintId: "coinciding-seats-strategy-repeat-interval",
        level: "strategy",
        validSubmissionCountAtOpen: 0,
      },
      {
        hintId: "coinciding-seats-next-step-list-common-seats",
        level: "next-step",
        validSubmissionCountAtOpen: 0,
      },
    ]);

    expect(markup).toContain(
      "Были проверенные попытки, но правильный ответ в этой тренировке не был получен.",
    );
    expect(markup).not.toContain("Результаты задач");
    expect(markup).not.toContain("Получилось с подсказкой");
  });

  it("shows full-solution study after incorrect attempts", () => {
    const markup = renderSummary("incorrect-only", [], {
      solutionId: "coinciding-seats-full-solution",
      validSubmissionCountAtOpen: 1,
    });

    expect(markup).toContain(
      "Были проверенные попытки, но правильный ответ в этой тренировке не был получен.",
    );
    expect(markup).toContain("Результаты задач");
    expect(markup).toContain("Посмотрено полное решение");
    expect(markup).not.toContain("Решено самостоятельно");
    expect(markup).not.toContain("Получилось с подсказкой");
  });

  it("gives solution exposure precedence after a later correct answer", () => {
    const markup = renderSummary(
      "eventually-correct",
      [
        {
          hintId: "coinciding-seats-focus-simultaneous-rules",
          level: "focus",
          validSubmissionCountAtOpen: 1,
        },
      ],
      {
        solutionId: "coinciding-seats-full-solution",
        validSubmissionCountAtOpen: 1,
      },
    );

    expect(markup).toContain("Посмотрено полное решение");
    expect(markup).not.toContain("Решено самостоятельно");
    expect(markup).not.toContain("Получилось с подсказкой");
    expect(markup).not.toContain(
      "За эту тренировку ты решил одну задачу с подсказкой.",
    );
    expect(markup).not.toContain("Что получилось");
  });

  it.each([
    "no-valid-submissions",
    "incorrect-only",
    "eventually-correct",
  ] as const)("never presents Finish as a skipped task for %s", (outcome) => {
    expect(renderSummary(outcome)).not.toContain("Задача пропущена");
  });

  it("links to mathematics overview, mathematics Progress and All courses after Finish", () => {
    const markup = renderSummary("eventually-correct");

    expect(markup).toContain('href="/5/mathematics">К обзору курса</a>');
    expect(markup).toContain(
      'href="/5/mathematics/progress">Прогресс по математике</a>',
    );
    expect(markup).toContain('href="/">Все курсы</a>');
    expect(markup).not.toContain('disabled=""');
  });

  it("renders two ordered independent results", () => {
    const markup = renderToStaticMarkup(
      <SessionSummary
        results={[
          {
            problemId: "coinciding-seats",
            problemTitle: "Совпадающие места",
            summary: {
              outcome: "eventually-correct",
              validSubmissionCount: 1,
              hintExposures: [],
              solutionExposure: null,
            },
          },
          {
            problemId: "guaranteed-sock-pair",
            problemTitle: "Носки в пакете",
            summary: {
              outcome: "eventually-correct",
              validSubmissionCount: 1,
              hintExposures: [],
              solutionExposure: null,
            },
          },
        ]}
      />,
    );

    expect(markup).toContain(
      "Все задачи этой тренировки решены самостоятельно.",
    );
    expect(markup.indexOf("Совпадающие места")).toBeLessThan(
      markup.indexOf("Носки в пакете"),
    );
    expect(markup.match(/Решено самостоятельно/g)).toHaveLength(2);
  });

  it("keeps per-problem support and solution labels distinct", () => {
    const markup = renderToStaticMarkup(
      <SessionSummary
        results={[
          {
            problemId: "coinciding-seats",
            problemTitle: "Совпадающие места",
            summary: {
              outcome: "eventually-correct",
              validSubmissionCount: 1,
              hintExposures: [
                {
                  hintId: "focus",
                  level: "focus",
                  validSubmissionCountAtOpen: 0,
                },
              ],
              solutionExposure: null,
            },
          },
          {
            problemId: "guaranteed-sock-pair",
            problemTitle: "Носки в пакете",
            summary: {
              outcome: "eventually-correct",
              validSubmissionCount: 2,
              hintExposures: [],
              solutionExposure: {
                solutionId: "guaranteed-sock-pair-full-solution",
                validSubmissionCountAtOpen: 1,
              },
            },
          },
        ]}
      />,
    );

    expect(markup).toContain("Получилось с подсказкой");
    expect(markup).toContain("Посмотрено полное решение");
    expect(markup).not.toContain("Решено самостоятельно");
    expect(markup.indexOf("Совпадающие места")).toBeLessThan(
      markup.indexOf("Носки в пакете"),
    );
  });

  it("renders independent and supported successes as separate ordered rows", () => {
    const markup = renderToStaticMarkup(
      <SessionSummary
        results={[
          {
            problemId: "coinciding-seats",
            problemTitle: "Совпадающие места",
            summary: {
              outcome: "eventually-correct",
              validSubmissionCount: 1,
              hintExposures: [],
              solutionExposure: null,
            },
          },
          {
            problemId: "guaranteed-sock-pair",
            problemTitle: "Носки в пакете",
            summary: {
              outcome: "eventually-correct",
              validSubmissionCount: 2,
              hintExposures: [
                {
                  hintId: "guaranteed-sock-pair-focus-guarantee",
                  level: "focus",
                  validSubmissionCountAtOpen: 1,
                },
              ],
              solutionExposure: null,
            },
          },
        ]}
      />,
    );

    expect(markup).toContain("Одну задачу ты решил сам.");
    expect(markup).toContain("В одной задаче получилось с подсказкой.");
    expect(markup).toContain("Решено самостоятельно");
    expect(markup).toContain("Получилось с подсказкой");
    expect(markup.indexOf("Совпадающие места")).toBeLessThan(
      markup.indexOf("Носки в пакете"),
    );
  });

  it("keeps an early unfinished problem factual without inventing an outcome", () => {
    const markup = renderToStaticMarkup(
      <SessionSummary
        results={[
          {
            problemId: "coinciding-seats",
            problemTitle: "Совпадающие места",
            summary: {
              outcome: "incorrect-only",
              validSubmissionCount: 1,
              hintExposures: [],
              solutionExposure: null,
            },
          },
        ]}
      />,
    );

    expect(markup).toContain(
      "Были проверенные попытки, но правильный ответ в этой тренировке не был получен.",
    );
    expect(markup).not.toContain("Результаты задач");
    expect(markup).not.toContain("Решено самостоятельно");
    expect(markup).not.toContain("Получилось с подсказкой");
  });

  it.each([
    {
      outcome: "incorrect-only",
      remainingText:
        "По задаче «Носки в пакете» были проверенные попытки, но правильный ответ не был получен.",
    },
    {
      outcome: "no-valid-submissions",
      remainingText: "По задаче «Носки в пакете» не было проверенного ответа.",
    },
  ] as const)(
    "scopes problem 2 remaining work after problem 1 succeeds: $outcome",
    ({ outcome, remainingText }) => {
      const markup = renderToStaticMarkup(
        <SessionSummary
          results={[
            {
              problemId: "coinciding-seats",
              problemTitle: "Совпадающие места",
              summary: {
                outcome: "eventually-correct",
                validSubmissionCount: 1,
                hintExposures: [],
                solutionExposure: null,
              },
            },
            {
              problemId: "guaranteed-sock-pair",
              problemTitle: "Носки в пакете",
              summary: {
                outcome,
                validSubmissionCount: outcome === "incorrect-only" ? 1 : 0,
                hintExposures: [],
                solutionExposure: null,
              },
            },
          ]}
        />,
      );

      expect(markup).toContain("Одну задачу ты решил сам.");
      expect(markup).toContain(remainingText);
      expect(markup).not.toContain(
        "правильный ответ в этой тренировке не был получен",
      );
      const resultsSection = markup.split("Результаты задач")[1];
      expect(resultsSection).toContain("Совпадающие места");
      expect(resultsSection).not.toContain("Носки в пакете");
      expect(markup.match(/Решено самостоятельно/g)).toHaveLength(1);
    },
  );

  it("gives an explicit Skip label precedence over attempts and hints", () => {
    const markup = renderToStaticMarkup(
      <SessionSummary
        results={[
          {
            problemId: "coinciding-seats",
            problemTitle: "Совпадающие места",
            summary: {
              outcome: "incorrect-only",
              validSubmissionCount: 1,
              hintExposures: [
                {
                  hintId: "coinciding-seats-focus-simultaneous-rules",
                  level: "focus",
                  validSubmissionCountAtOpen: 1,
                },
              ],
              solutionExposure: null,
            },
            taskOutcome: "skipped",
          },
        ]}
      />,
    );

    expect(markup).toContain("Задача пропущена");
    expect(markup).toContain("Совпадающие места");
    expect(markup).not.toContain("Получилось с подсказкой");
    expect(markup).not.toContain("Что осталось");
  });

  it.each([
    {
      label: "Решено самостоятельно",
      summary: {
        outcome: "eventually-correct",
        validSubmissionCount: 1,
        hintExposures: [],
        solutionExposure: null,
      },
    },
    {
      label: "Получилось с подсказкой",
      summary: {
        outcome: "eventually-correct",
        validSubmissionCount: 1,
        hintExposures: [
          {
            hintId: "guaranteed-sock-pair-focus-guarantee",
            level: "focus",
            validSubmissionCountAtOpen: 0,
          },
        ],
        solutionExposure: null,
      },
    },
    {
      label: "Посмотрено полное решение",
      summary: {
        outcome: "incorrect-only",
        validSubmissionCount: 1,
        hintExposures: [],
        solutionExposure: {
          solutionId: "guaranteed-sock-pair-full-solution",
          validSubmissionCountAtOpen: 1,
        },
      },
    },
  ] as const)(
    "keeps skipped and $label results distinct and ordered",
    ({ label, summary }) => {
      const markup = renderToStaticMarkup(
        <SessionSummary
          results={[
            {
              problemId: "coinciding-seats",
              problemTitle: "Совпадающие места",
              summary: {
                outcome: "no-valid-submissions",
                validSubmissionCount: 0,
                hintExposures: [],
                solutionExposure: null,
              },
              taskOutcome: "skipped",
            },
            {
              problemId: "guaranteed-sock-pair",
              problemTitle: "Носки в пакете",
              summary,
            },
          ]}
        />,
      );
      const resultsSection = markup.split("Результаты задач")[1];

      expect(resultsSection).toContain("Задача пропущена");
      expect(resultsSection).toContain(label);
      expect(resultsSection.indexOf("Совпадающие места")).toBeLessThan(
        resultsSection.indexOf("Носки в пакете"),
      );
      expect(markup).not.toContain(
        "По задаче «Совпадающие места» не было проверенного ответа.",
      );
    },
  );
});

it("labels Review separately and never calls solution-exposed work unsupported", () => {
  const summary = renderToStaticMarkup(
    <SessionSummary
      mode="review"
      results={[
        {
          problemId: "coinciding-seats",
          problemTitle: "Совпадающие места",
          summary: {
            outcome: "eventually-correct",
            validSubmissionCount: 2,
            hintExposures: [
              {
                hintId: "focus",
                level: "focus",
                validSubmissionCountAtOpen: 1,
              },
              {
                hintId: "strategy",
                level: "strategy",
                validSubmissionCountAtOpen: 1,
              },
              {
                hintId: "next",
                level: "next-step",
                validSubmissionCountAtOpen: 1,
              },
            ],
            solutionExposure: {
              solutionId: "solution",
              validSubmissionCountAtOpen: 1,
            },
          },
        },
      ]}
    />,
  );
  expect(summary).toContain("Повторная попытка завершена");
  expect(summary).toContain("Посмотрено полное решение");
  expect(summary).not.toContain("Решено самостоятельно");
  expect(summary).not.toContain("Как гарантировать результат");
});

const openCourses = { russian: true, informatics: true, literature: true };

it.each([
  ["mathematics", "coinciding-seats"],
  ["russian", "ru5-01"],
  ["informatics", "inf5-01"],
  ["literature", "lit5-04"],
] as const)(
  "offers explicit same-course continuation and repetition for selected %s",
  (subject, task) => {
    const markup = renderToStaticMarkup(
      <SessionSummary
        results={[]}
        plan={{ version: 6, grade: 5, subject, problemIds: [task] }}
        russianPracticeAvailable
        informaticsPracticeAvailable
        literaturePracticeAvailable
        courseStartAvailability={openCourses}
      />,
    );
    expect(markup).toContain("Самостоятельный выбор");
    expect(markup).toContain(
      `href="/5/${subject}/practice">Продолжить практику</a>`,
    );
    expect(markup).toContain(
      `href="/5/${subject}/practice?task=${task}">Решить ещё раз</a>`,
    );
  },
);

it("keeps navigation available while a course pauses new sessions", () => {
  const markup = renderToStaticMarkup(
    <SessionSummary
      results={[]}
      plan={{
        version: 6,
        grade: 5,
        subject: "informatics",
        problemIds: ["inf5-01"],
      }}
      informaticsPracticeAvailable
      courseStartAvailability={{ ...openCourses, informatics: false }}
    />,
  );
  expect(markup).toContain('href="/5/informatics">К обзору курса</a>');
  expect(markup).toContain(
    'href="/5/informatics/catalog">Открыть каталог задач</a>',
  );
  expect(markup).not.toContain("/5/informatics/practice");
});

import { plannedCourse, courseCopy } from "./course-presentation";
import { courseHref, selectedPracticeHref } from "./course-routes";
import {
  PRACTICE_COURSES,
  type CoursePracticeSubject,
} from "../domain/practice-course";
import Link from "next/link";
import type { RefObject } from "react";
import { HomeNavigation } from "../../../app/home-navigation";

import type { PracticeSummary } from "../application/practice-state";
import type { ReasoningCheckpointInterpretation } from "../application/reasoning-checkpoint";
import styles from "./session-summary.module.scss";
import type { PracticeSessionResult } from "./two-problem-session-state";
import {
  packById,
  SELECTED_PRACTICE_VERSION,
  packHref,
  packIdFromCompletedProblemIds,
  type CorePracticePlan,
  type PackId,
  type CompletedPracticeEpisodeMode,
} from "../application/completed-practice-episode";
import { getLearningPathProjection } from "../application/learning-path";
import {
  getPracticeJourneyLevel,
  getPracticeJourneyRewardDelta,
  type PracticeJourneyFinish,
} from "../application/practice-journey";

type SessionSummaryProps = Readonly<{
  results: readonly PracticeSessionResult[];
  plan?: CorePracticePlan;
  reasoningInterpretation?: ReasoningCheckpointInterpretation | null;
  tableInterpretation?: ReasoningCheckpointInterpretation | null;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  journeyFinish?: PracticeJourneyFinish | null;
  completedPackIds?: readonly PackId[] | null;
  mode?: CompletedPracticeEpisodeMode;
  russianPracticeAvailable?: boolean;
  informaticsPracticeAvailable?: boolean;
  literaturePracticeAvailable?: boolean;
  courseStartAvailability?: Readonly<Record<CoursePracticeSubject, boolean>>;
}>;

export function getPracticeRemainingText(
  outcome: PracticeSummary["outcome"],
  problemTitle?: string,
): string | null {
  switch (outcome) {
    case "no-valid-submissions":
      return problemTitle
        ? `По задаче «${problemTitle}» не было проверенного ответа.`
        : "В этой тренировке по задаче не было проверенного ответа.";
    case "incorrect-only":
      return problemTitle
        ? `По задаче «${problemTitle}» были проверенные попытки, но правильный ответ не был получен.`
        : "Были проверенные попытки, но правильный ответ в этой тренировке не был получен.";
    case "eventually-correct":
      return null;
  }
}

export function getPracticeResultLabel(
  summary: PracticeSummary,
  taskOutcome?: PracticeSessionResult["taskOutcome"],
): string | null {
  if (taskOutcome === "skipped") {
    return "Задача пропущена";
  }

  if (summary.solutionExposure) {
    return "Посмотрено полное решение";
  }

  if (summary.outcome !== "eventually-correct") {
    return null;
  }

  return summary.hintExposures.length > 0
    ? "Получилось с подсказкой"
    : "Решено самостоятельно";
}

function getSuccessOverview(
  results: readonly PracticeSessionResult[],
  plannedCount: number,
) {
  const labels = results.map((result) =>
    getPracticeResultLabel(result.summary, result.taskOutcome),
  );
  const independentCount = labels.filter(
    (label) => label === "Решено самостоятельно",
  ).length;
  const supportedCount = labels.filter(
    (label) => label === "Получилось с подсказкой",
  ).length;

  if (independentCount === plannedCount && results.length > 1) {
    return "Все задачи этой тренировки решены самостоятельно.";
  }

  return [
    independentCount === 1 ? "Одну задачу ты решил сам." : null,
    supportedCount === 1 ? "В одной задаче получилось с подсказкой." : null,
    independentCount === 2 ? "Две задачи ты решил самостоятельно." : null,
    supportedCount === 2 ? "В двух задачах получилось с подсказкой." : null,
    supportedCount === 3 ? "В трёх задачах получилось с подсказкой." : null,
    independentCount >= 3 ? `Самостоятельно: ${independentCount}.` : null,
    supportedCount > 3 ? `С подсказкой: ${supportedCount}.` : null,
  ]
    .filter(Boolean)
    .join(" ");
}

export function SessionSummary({
  results,
  plan,
  reasoningInterpretation,
  tableInterpretation,
  headingRef,
  journeyFinish,
  completedPackIds,
  mode,
  russianPracticeAvailable,
  informaticsPracticeAvailable,
  literaturePracticeAvailable,
  courseStartAvailability,
}: SessionSummaryProps) {
  const course = plannedCourse(plan) ?? "mathematics";
  const overviewHref = courseHref(course);
  const selected = plan?.version === SELECTED_PRACTICE_VERSION ? plan : null;
  const courseAvailable =
    course === "mathematics" ||
    (course === "russian"
      ? russianPracticeAvailable
      : course === "literature"
        ? literaturePracticeAvailable
        : informaticsPracticeAvailable);
  const presentedResults = results.flatMap((result) => {
    const label = getPracticeResultLabel(result.summary, result.taskOutcome);

    return label ? [{ ...result, label }] : [];
  });
  const remainingResults = results.filter(
    (result) =>
      result.taskOutcome !== "skipped" &&
      result.summary.outcome !== "eventually-correct",
  );
  const plannedCount = plan?.problemIds.length ?? results.length;
  const skippedCount = results.filter(
    (result) => result.taskOutcome === "skipped",
  ).length;
  const successOverview = getSuccessOverview(results, plannedCount);

  const remainingText = remainingResults
    .map((result) =>
      getPracticeRemainingText(
        result.summary.outcome,
        results.length > 1 ? result.problemTitle : undefined,
      ),
    )
    .filter(Boolean)
    .join(" ");

  const singleResult = results.length === 1 ? results[0] : null;
  const singleLabel = singleResult
    ? getPracticeResultLabel(singleResult.summary, singleResult.taskOutcome)
    : null;
  const singleOverview =
    singleLabel === "Решено самостоятельно"
      ? "В этой тренировке ты решил задачу самостоятельно."
      : singleLabel === "Получилось с подсказкой"
        ? "За эту тренировку ты решил одну задачу с подсказкой."
        : "";
  const overview = singleResult ? singleOverview : successOverview;
  const encouragement =
    mode === "review"
      ? "Хорошая работа — ты завершил повторную попытку. Теперь можно спокойно посмотреть на её результат."
      : "Хорошая работа — ты завершил тренировку. Теперь можно спокойно посмотреть, что получилось и что осталось.";

  const showSuccessOverview = overview.length > 0;
  const journeyReward =
    journeyFinish && journeyFinish.earnedXp > 0
      ? getPracticeJourneyRewardDelta(
          Math.max(0, journeyFinish.totalXp - journeyFinish.earnedXp),
          journeyFinish.totalXp,
        )
      : null;
  const journeyLevel = journeyFinish
    ? getPracticeJourneyLevel(journeyFinish.totalXp)
    : null;
  const hasJourneyCelebration =
    journeyReward !== null &&
    (journeyReward.newLevel !== null || journeyReward.newBadges.length > 0);
  const completedPackId =
    mode === "pack"
      ? packIdFromCompletedProblemIds(results.map((result) => result.problemId))
      : null;
  const learningPath =
    completedPackId && completedPackIds?.includes(completedPackId)
      ? getLearningPathProjection(completedPackIds)
      : null;
  const nextPathPack = learningPath?.nextPackId
    ? packById(learningPath.nextPackId)
    : null;
  const canContinue =
    courseAvailable &&
    (course === "mathematics" || courseStartAvailability?.[course]);
  const continuation = !canContinue
    ? null
    : nextPathPack
      ? { href: packHref(nextPathPack.id), label: "Продолжить путь" }
      : completedPackId
        ? { href: "/practice/choose", label: "Выбрать тренировку" }
        : { href: overviewHref + "/practice", label: "Продолжить практику" };
  const sockResult = results.find(
    (result) =>
      result.problemId === "guaranteed-sock-pair" ||
      result.problemId === "parrots-guaranteed-colors",
  );
  const reasoning =
    !selected && sockResult
      ? (reasoningInterpretation ?? {
          learnerLabel: "Как гарантировать результат",
          progressGroup: null,
          conclusion: "Пока рано сказать",
        })
      : null;
  const tableResult = results.find(
    (result) =>
      result.problemId === "table-impossible-sums" ||
      result.problemId === "brothers-ages-products",
  );
  const tableReasoning =
    !selected && tableResult
      ? (tableInterpretation ?? {
          learnerLabel: "Доказывать, что что-то невозможно",
          progressGroup: null,
          conclusion: "Пока рано сказать",
        })
      : null;

  return (
    <main className={styles.summary}>
      <HomeNavigation current="Итоги" />
      <div className={styles.content}>
        <div className={styles.learning}>
          <header className={styles.header}>
            <p className={styles.eyebrow}>
              {PRACTICE_COURSES[course].label} · 5 класс
              {selected && " · Самостоятельный выбор"}
            </p>
            <h1 ref={headingRef} tabIndex={-1}>
              {mode === "review"
                ? "Повторная попытка завершена"
                : "Тренировка завершена"}
            </h1>
            <p className={styles.encouragement}>{encouragement}</p>
            {continuation && (
              <Link
                className={styles.primary}
                href={continuation.href}
                prefetch={false}
              >
                {continuation.label}
              </Link>
            )}
            <p>
              Здесь только факты об этой тренировке — не оценка твоих
              способностей.
            </p>
          </header>

          {journeyFinish && journeyLevel ? (
            <section
              aria-labelledby="summary-journey-title"
              aria-live="polite"
              className={`${styles.section} ${hasJourneyCelebration ? styles.celebration : ""}`}
            >
              <h2 id="summary-journey-title">
                {hasJourneyCelebration ? "Награда за путь" : "Путь практики"}
              </h2>
              <div className={styles["xp-totals"]}>
                <div>
                  <p className={styles.xp}>
                    {journeyFinish.earnedXp > 0 ? "+" : ""}
                    {journeyFinish.earnedXp} XP
                  </p>
                  <p>За эту тренировку</p>
                </div>
                <div>
                  <p className={styles.xp}>Всего {journeyFinish.totalXp} XP</p>
                  <p>За практику по всем предметам</p>
                </div>
              </div>
              {journeyReward?.newLevel ? (
                <div className={styles.reward}>
                  <span aria-hidden="true" className={styles["reward-icon"]}>
                    ★
                  </span>
                  <div>
                    <p className={styles["reward-kicker"]}>
                      Новый уровень пути
                    </p>
                    <h3>
                      Уровень пути {journeyReward.newLevel.level} ·{" "}
                      {journeyReward.newLevel.label}
                    </h3>
                  </div>
                </div>
              ) : null}
              {journeyReward?.newBadges.map((badge) => (
                <div className={styles.reward} key={badge.threshold}>
                  <span aria-hidden="true" className={styles["reward-icon"]}>
                    ★
                  </span>
                  <div>
                    <p className={styles["reward-kicker"]}>Новая медаль</p>
                    <h3>{badge.label}</h3>
                  </div>
                </div>
              ))}
              {!hasJourneyCelebration ? (
                <p>
                  Уровень пути {journeyLevel.level} · {journeyLevel.label}
                </p>
              ) : null}
              <p>
                XP — награда за решения. Повтор задачи приносит только прибавку
                к лучшей награде.
              </p>
              <p>
                За верный ответ без помощи — 10 XP, с подсказкой — 5 XP. Разбор
                после верного ответа сохраняет награду.
              </p>
              <p>Уровень пути и медали отражают накопленные XP.</p>
            </section>
          ) : null}

          {mode === "review" ? (
            <p>
              Это отдельная попытка знакомой задачи. Она не меняет выводы о
              навыках и выбор следующей полезной задачи.
            </p>
          ) : null}
          {plan ? (
            <section className={styles.section}>
              <h2>Задачи тренировки</h2>
              <p>
                Открыто задач: {results.length} из {plannedCount}.
              </p>
              <p>Из открытых пропущено: {skippedCount}.</p>
              <p>Не открыто: {plannedCount - results.length}.</p>
            </section>
          ) : null}
          {showSuccessOverview ? (
            <section className={`${styles.section} ${styles.success}`}>
              <h2>Что получилось</h2>
              <p>{overview}</p>
            </section>
          ) : null}

          {remainingText ? (
            <section className={styles.section}>
              <h2>Что осталось</h2>
              <p>{remainingText}</p>
            </section>
          ) : null}

          {presentedResults.length > 0 ? (
            <section className={styles.section}>
              <h2>Результаты задач</h2>
              <div className={styles.results}>
                {presentedResults.map((result) => (
                  <div className={styles.result} key={result.problemId}>
                    <h3>{result.problemTitle}</h3>
                    <p>{result.label}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {reasoning ? (
            <section className={styles.section}>
              <h2>{reasoning.learnerLabel}</h2>
              {reasoning.progressGroup ? (
                <p>{reasoning.progressGroup}</p>
              ) : null}
              <p>{reasoning.conclusion}</p>
            </section>
          ) : null}
          {tableReasoning ? (
            <section className={styles.section}>
              <h2>{tableReasoning.learnerLabel}</h2>
              {tableReasoning.progressGroup ? (
                <p>{tableReasoning.progressGroup}</p>
              ) : null}
              <p>{tableReasoning.conclusion}</p>
            </section>
          ) : null}
        </div>
        <aside className={styles.sidebar} aria-label="Следующие действия">
          <div
            aria-label="Действия после тренировки"
            className={styles.actions}
          >
            <h2>Что дальше</h2>
            {courseAvailable ? (
              <Link
                className={continuation ? styles.secondary : styles.primary}
                href={overviewHref}
              >
                К обзору курса
              </Link>
            ) : (
              <Link className={styles.primary} href="/">
                Все курсы
              </Link>
            )}
            <Link
              className={styles.secondary}
              href={
                courseAvailable
                  ? overviewHref + "/progress"
                  : `/progress?grade=5&subject=${course}`
              }
            >
              Прогресс {courseCopy[course].topic}
            </Link>
            {selected && courseAvailable && (
              <>
                {canContinue && (
                  <Link
                    className={styles.secondary}
                    href={selectedPracticeHref(course, selected.problemIds[0])}
                    prefetch={false}
                  >
                    Решить ещё раз
                  </Link>
                )}
                <Link
                  className={styles.secondary}
                  href={`${overviewHref}/catalog`}
                >
                  Открыть каталог задач
                </Link>
              </>
            )}
            {completedPackId && nextPathPack ? (
              <p>
                Следующий ориентир пути — «{nextPathPack.name}». Это не оценка
                сложности или знаний.
              </p>
            ) : completedPackId && learningPath?.allRecorded ? (
              <p>
                Во всех наборах пути есть сохранённое завершение. Можно выбрать
                любой набор и пройти его ещё раз.
              </p>
            ) : null}
            {courseAvailable ? (
              <Link className={styles.secondary} href="/">
                Все курсы
              </Link>
            ) : null}
          </div>
        </aside>
      </div>
    </main>
  );
}

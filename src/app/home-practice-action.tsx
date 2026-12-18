"use client";
import {
  plannedCourse,
  courseCopy,
} from "../modules/practice/ui/course-presentation";

import { courseHref } from "../modules/practice/ui/course-routes";
import { AdaptiveCoreEntry } from "../modules/practice/ui/adaptive-core-entry";
import { selectNextPracticeWork } from "../modules/practice/application/next-practice-work";

import Link from "next/link";
import {
  Component,
  createRef,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { verifyPersistedReasoningCheckpointObservation } from "./practice/actions";
import {
  readServerAdaptiveRecommendation,
  readServerPracticeJourney,
  readServerReviewAvailability,
  readServerLearningPath,
} from "../modules/learner/progress-client";
import type { AdaptiveRecommendationResult } from "../modules/practice/application/adaptive-recommendation";
import {
  PRACTICE_PACKS,
  packHref,
  packIdFromProblemIds,
  packIdFromCompletedProblemIds,
  packById,
  type PackId,
} from "../modules/practice/application/completed-practice-episode";
import {
  getStoredProblemTitle,
  readVerifiedLatestCompletedResults,
  readVerifiedPracticeSessionSnapshot,
  type UnfinishedPracticeSessionSnapshot,
  type PracticeTransition,
} from "../modules/practice/ui/practice-session-storage";
import {
  getPracticeRemainingText,
  getPracticeResultLabel,
} from "../modules/practice/ui/session-summary";
import type { PracticeSessionResult } from "../modules/practice/ui/two-problem-session-state";
import { ensureServerProgressImported } from "../modules/practice/ui/server-progress-import";
import { HomePracticeJourney } from "../modules/practice/ui/practice-journey";
import { getLearningPathProjection } from "../modules/practice/application/learning-path";

import styles from "./page.module.scss";
import { getUnfinishedPracticePosition } from "../modules/practice/ui/unfinished-practice-label";
import { PracticeTransitionEntry } from "../modules/practice/ui/practice-transition-entry";
import { ReviewEntry } from "../modules/practice/ui/review-entry";
import { AdaptiveRecommendationCard } from "../modules/practice/ui/adaptive-recommendation";
import { useLearnerViewReady } from "./identity/learner-view-readiness";
import type { PracticeSubject } from "../modules/practice/domain/practice-course";

type StoredPractice = Readonly<{
  transition?: PracticeTransition;
  unfinished: UnfinishedPracticeSessionSnapshot | null;
  completed: readonly PracticeSessionResult[] | null;
  completedSessionId?: string | null;
  completedCourse?: boolean;
  completedLoadError?: boolean;
  availability: AdaptiveRecommendationResult;
  hasPracticeHistory: boolean;
  adaptiveCoreAvailable?: boolean;
  reviewAvailable?: boolean | null;
  completedPackIds?: readonly PackId[] | null;
}>;

export function HomeCurrentPracticeLink() {
  const enabled = useLearnerViewReady();
  const [draft, setDraft] = useState<Awaited<
    ReturnType<typeof readVerifiedPracticeSessionSnapshot>
  > | null>(null);
  const [retry, setRetry] = useState(0);
  if (!enabled && draft) setDraft(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void readVerifiedPracticeSessionSnapshot(
      verifyPersistedReasoningCheckpointObservation,
    ).then(
      (value) => {
        if (active) setDraft(value);
      },
      () => {
        if (active) setDraft(null);
      },
    );
    const refresh = () => setRetry((value) => value + 1);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [enabled, retry]);

  const snapshot = enabled ? draft?.value : null;
  const transition = enabled ? draft?.transition : null;
  return (
    <Link href="/practice" aria-live="polite">
      {transition?.pending
        ? "Повторить сохранение тренировки"
        : snapshot
          ? `${"status" in snapshot ? "Завершить" : "Продолжить"} тренировку · ${getUnfinishedPracticePosition(snapshot)}`
          : transition
            ? courseCopy[transition.subject].continue
            : "Открыть тренировку"}
    </Link>
  );
}

export function HomePracticeEntry({
  practiceHref,
}: { practiceHref?: string } = {}) {
  return (
    <HomePracticeAction
      enabled={useLearnerViewReady()}
      practiceHref={practiceHref}
    />
  );
}

function PublicPracticeAction({
  practiceHref = "/practice",
}: {
  practiceHref?: string;
}) {
  return (
    <section>
      <h2>Потренируйся решать задачи</h2>
      <p>Выбери 3, 5 или 10 задач.</p>
      <p>Попробуй решить задачу сам. Если понадобится, открой подсказку.</p>
      <Link className={styles.primary} href={practiceHref}>
        Открыть тренировку
      </Link>
    </section>
  );
}

export function HomePracticeAction({
  enabled = true,
  practiceHref,
}: {
  enabled?: boolean;
  practiceHref?: string;
}) {
  const [stored, setStored] = useState<StoredPractice | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [unsupportedState, setUnsupportedState] = useState(false);
  const [loadRetry, setLoadRetry] = useState(0);
  const [summaryRetryFor, setSummaryRetryFor] = useState<StoredPractice | null>(
    null,
  );
  const [wasEnabled, setWasEnabled] = useState(enabled);
  if (wasEnabled !== enabled) {
    setWasEnabled(enabled);
    setStored(null);
    setLoadError(false);
    setUnsupportedState(false);
    setSummaryRetryFor(null);
  }
  const summaryRetryPending = stored !== null && summaryRetryFor === stored;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void readVerifiedPracticeSessionSnapshot(
        verifyPersistedReasoningCheckpointObservation,
      )
        .then(async (unfinished) => {
          if (!active) return;
          if (unfinished.value || unfinished.transition) {
            setStored({
              unfinished: unfinished.value,
              ...(unfinished.transition
                ? { transition: unfinished.transition }
                : {}),
              completed: null,
              availability: { status: "none" },
              hasPracticeHistory: false,
            });
            // A previous Summary is secondary to the recoverable current episode.
            void readVerifiedLatestCompletedResults(
              verifyPersistedReasoningCheckpointObservation,
            ).then(
              (completed) => {
                if (active)
                  setStored((current) =>
                    current
                      ? {
                          ...current,
                          completed: completed.value,
                          completedSessionId: completed.sessionId,
                          completedCourse: !!plannedCourse(completed.plan),
                        }
                      : current,
                  );
              },
              () => {
                if (active)
                  setStored((current) =>
                    current
                      ? { ...current, completedLoadError: true }
                      : current,
                  );
              },
            );
            return;
          }
          const completed = await readVerifiedLatestCompletedResults(
            verifyPersistedReasoningCheckpointObservation,
          );
          let adaptive: Pick<
            StoredPractice,
            | "availability"
            | "adaptiveCoreAvailable"
            | "hasPracticeHistory"
            | "reviewAvailable"
            | "completedPackIds"
          > = {
            availability: { status: "none" },
            hasPracticeHistory: false,
            completedPackIds: [],
          };
          if (!unfinished.value) {
            await ensureServerProgressImported();
            const [availability, reviewAvailable, completedPackIds] =
              await Promise.all([
                readServerAdaptiveRecommendation(),
                readServerReviewAvailability().catch(() => null),
                readServerLearningPath().catch(() => null),
              ]);
            adaptive = { ...availability, reviewAvailable, completedPackIds };
          }
          if (active)
            setStored({
              unfinished: unfinished.value,
              completed: completed.value,
              completedSessionId: completed.sessionId,
              completedCourse: !!plannedCourse(completed.plan),
              ...adaptive,
            });
        })
        .catch((error: unknown) => {
          if (active) {
            setStored(null);
            if (
              error instanceof Error &&
              error.name === "UnsupportedPracticeStateError"
            )
              setUnsupportedState(true);
            else setLoadError(true);
          }
        });
    });
    return () => {
      active = false;
    };
  }, [enabled, loadRetry]);

  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      setLoadError(false);
      setUnsupportedState(false);
      setLoadRetry((value) => value + 1);
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [enabled]);

  async function retrySummary() {
    if (!stored || summaryRetryPending) return;
    setSummaryRetryFor(stored);
    try {
      const completed = await readVerifiedLatestCompletedResults(
        verifyPersistedReasoningCheckpointObservation,
      );
      setStored((current) =>
        current === stored
          ? {
              ...current,
              completed: completed.value,
              completedSessionId: completed.sessionId,
              completedCourse: !!plannedCourse(completed.plan),
              completedLoadError: false,
            }
          : current,
      );
    } catch {
      setStored((current) =>
        current === stored ? { ...current, completedLoadError: true } : current,
      );
    } finally {
      setSummaryRetryFor((current) => (current === stored ? null : current));
    }
  }

  let fallback: ReactNode;
  if (enabled && unsupportedState) {
    fallback = (
      <>
        <h2>Тренировка из более новой версии</h2>
        <p role="status">
          Сохранённая тренировка не поддерживается этой версией. Данные
          сохранены. Вернись к более новой версии, чтобы продолжить её.
        </p>
        <button
          className={styles.primary}
          onClick={() => {
            setUnsupportedState(false);
            setLoadRetry((value) => value + 1);
          }}
          type="button"
        >
          Проверить снова
        </button>
      </>
    );
  } else if (enabled && loadError) {
    fallback = (
      <>
        <h2>Не удалось проверить твою тренировку</h2>
        <p role="alert">Не удалось проверить сохранённую тренировку.</p>
        <button
          className={styles.primary}
          onClick={() => {
            setLoadError(false);
            setLoadRetry((value) => value + 1);
          }}
          type="button"
        >
          Повторить
        </button>
        <Link className={styles.secondary} href="/practice">
          Открыть тренировку
        </Link>
      </>
    );
  }
  return (
    <HomePracticeContent
      practiceHref={practiceHref}
      stored={enabled && !fallback ? stored : null}
      fallback={fallback}
      onSummaryRetry={retrySummary}
      summaryRetryPending={summaryRetryPending}
      onPathRetry={() => {
        setStored(null);
        setLoadRetry((value) => value + 1);
      }}
    />
  );
}

export function HomePracticeContent({
  stored,
  fallback,
  onPathRetry,
  onSummaryRetry,
  summaryRetryPending,
  practiceHref = "/practice",
}: {
  stored: StoredPractice | null;
  fallback?: ReactNode;
  onPathRetry?: () => void;
  onSummaryRetry?: () => void;
  summaryRetryPending?: boolean;
  practiceHref?: string;
}) {
  if (!stored)
    return (
      <HomePracticeLayout>
        {fallback ?? <PublicPracticeAction practiceHref={practiceHref} />}
      </HomePracticeLayout>
    );
  if (stored.transition)
    return (
      <HomePracticeLayout stored={stored}>
        <PracticeTransitionEntry {...stored.transition} />
      </HomePracticeLayout>
    );
  const path =
    stored.completedPackIds === null
      ? null
      : getLearningPathProjection(stored.completedPackIds ?? []);
  const returning =
    (stored.completed !== null && !stored.completedCourse) ||
    stored.hasPracticeHistory;
  const nextWork = selectNextPracticeWork({
    hasUnfinished: !!stored.unfinished,
    adaptiveCoreAvailable: stored.adaptiveCoreAvailable,
    recommendation: stored.availability,
    returning,
    completedPackIds:
      stored.completedPackIds ?? (stored.completedPackIds === null ? null : []),
  });
  const nextPathPack =
    nextWork.kind === "pack" ? packById(nextWork.packId) : null;
  const neutral =
    !stored.unfinished &&
    !stored.adaptiveCoreAvailable &&
    stored.availability.status !== "recommendation" &&
    returning &&
    path?.allRecorded === true;
  return (
    <HomePracticeLayout
      stored={stored}
      neutral={neutral}
      onSummaryRetry={onSummaryRetry}
      summaryRetryPending={summaryRetryPending}
    >
      {stored.unfinished ? (
        <section aria-label="Текущая тренировка">
          <h2>Тренировка не закончена</h2>
          <p>{getUnfinishedPracticePosition(stored.unfinished)}</p>
          {"status" in stored.unfinished ? (
            <p>Можно завершить тренировку и посмотреть итоги.</p>
          ) : (
            <>
              <p>Можно продолжить с того же места.</p>
              <p>{getStoredProblemTitle(stored.unfinished)}</p>
            </>
          )}
          <Link
            className={styles.primary}
            href={
              stored.unfinished.mode === "pack"
                ? packHref(
                    ("status" in stored.unfinished
                      ? packIdFromCompletedProblemIds(
                          stored.unfinished.completedResults.map(
                            (result) => result.problemId,
                          ),
                        )
                      : packIdFromProblemIds(stored.unfinished.problemIds))!,
                  )
                : stored.unfinished.mode === "review"
                  ? "/practice/review"
                  : "mode" in stored.unfinished
                    ? "/practice/transfer"
                    : "plan" in stored.unfinished &&
                        plannedCourse(stored.unfinished.plan)
                      ? "/practice"
                      : practiceHref
            }
          >
            {"status" in stored.unfinished
              ? "Завершить тренировку"
              : "plan" in stored.unfinished &&
                  plannedCourse(stored.unfinished.plan)
                ? courseCopy[plannedCourse(stored.unfinished.plan)!].continue
                : "Продолжить тренировку"}
          </Link>
        </section>
      ) : nextWork.kind === "adaptive-core" ? (
        <AdaptiveCoreEntry
          actionClassName={styles.primary}
          practiceHref={practiceHref}
        />
      ) : nextWork.kind === "adaptive" ? (
        <AdaptiveRecommendationCard
          recommendation={nextWork.recommendation}
          actionClassName={styles.primary}
        />
      ) : nextWork.kind === "core" ? (
        <section>
          <p className={styles.eyebrow}>Что сейчас?</p>
          <h2>Начни с первой тренировки</h2>
          <p>Выбери 3, 5 или 10 задач.</p>
          <p>
            Попробуй решить задачу самостоятельно. Если понадобится, помощь
            можно открыть по ходу решения.
          </p>
          <Link className={styles.primary} href={practiceHref}>
            Начать тренировку
          </Link>
        </section>
      ) : nextWork.kind === "path-error" ? (
        <section aria-label="Путь тренировок">
          <p role="alert">Не удалось загрузить отметки пути.</p>
          {onPathRetry ? (
            <button
              type="button"
              className={styles.primary}
              onClick={onPathRetry}
            >
              Повторить
            </button>
          ) : null}
          <Link className={styles.secondary} href="/practice/choose">
            Выбрать набор
          </Link>
        </section>
      ) : nextPathPack ? (
        <section aria-label="Путь тренировок">
          <p className={styles.eyebrow}>ПУТЬ ТРЕНИРОВОК</p>
          <h2>Продолжи с набора «{nextPathPack.name}»</h2>
          <p>
            В наборе 3 задачи. Это следующий набор по порядку прохождения. Можно
            выбрать другой.
          </p>
          <Link className={styles.primary} href={packHref(nextPathPack.id)}>
            Продолжить путь
          </Link>
        </section>
      ) : (
        <section aria-label="Путь тренировок">
          <p className={styles.eyebrow}>ПУТЬ ТРЕНИРОВОК</p>
          <h2>Во всех наборах есть сохранённое завершение</h2>
          <p>
            Это не означает, что вся математика 5 класса освоена. Можно
            вернуться к любому набору и потренироваться ещё.
          </p>
          <Link className={styles.primary} href="/practice/choose">
            Выбрать тренировку
          </Link>
        </section>
      )}
    </HomePracticeLayout>
  );
}

class HomeNextAction extends Component<
  {
    className: string;
    children: ReactNode;
  },
  object,
  HTMLElement | null
> {
  private region = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate() {
    const active = document.activeElement;
    return active instanceof HTMLElement &&
      this.region.current?.contains(active)
      ? active
      : null;
  }

  componentDidUpdate(
    _previousProps: Readonly<{ className: string; children: ReactNode }>,
    _previousState: object,
    previousFocus: HTMLElement | null,
  ) {
    // Restore focus only when replacing its DOM node left focus on the body.
    if (
      previousFocus &&
      !previousFocus.isConnected &&
      document.activeElement === document.body
    ) {
      this.region.current
        ?.querySelector<HTMLElement>("a[href], button:enabled")
        ?.focus();
    }
  }

  render() {
    return (
      <div
        ref={this.region}
        className={this.props.className}
        aria-live="polite"
        aria-atomic="true"
      >
        {this.props.children}
      </div>
    );
  }
}

function HomePracticeLayout({
  children,
  stored,
  neutral = false,
  onSummaryRetry,
  summaryRetryPending,
}: Readonly<{
  children: ReactNode;
  stored?: StoredPractice;
  neutral?: boolean;
  onSummaryRetry?: () => void;
  summaryRetryPending?: boolean;
}>) {
  return (
    <div className={styles.content}>
      <div className={styles["main-column"]}>
        <header className={styles.introduction}>
          <h1>Что лучше сделать сейчас</h1>
        </header>
        <HomeNextAction
          className={
            styles["next-action"] + (neutral ? " " + styles.neutral : "")
          }
        >
          {children}
        </HomeNextAction>
        <Link
          className={styles.secondary + " " + styles["mobile-progress"]}
          href={courseHref("mathematics") + "/progress"}
        >
          Мой прогресс
        </Link>
        <section
          className={styles["secondary-area"]}
          aria-labelledby="secondary-title"
        >
          <h2 id="secondary-title">Ещё можно</h2>
          <div className={styles.destinations}>
            <section
              className={styles.card}
              aria-labelledby="choose-practice-title"
            >
              <h3 id="choose-practice-title">Выбрать тренировку</h3>
              <p>
                Наборы: {PRACTICE_PACKS.length}. В каждом по{" "}
                {PRACTICE_PACKS[0].problemIds.length} задачи. Выбирай тему сам.
              </p>
              <Link className={styles.secondary} href="/practice/choose">
                Выбрать набор
              </Link>
            </section>
            {stored?.adaptiveCoreAvailable &&
            !stored.unfinished &&
            stored.availability.status === "recommendation" ? (
              <AdaptiveRecommendationCard
                recommendation={stored.availability}
                actionClassName={styles.secondary}
                className={styles.card}
              />
            ) : null}
            {stored &&
            !stored.unfinished &&
            stored.reviewAvailable !== undefined ? (
              <ReviewEntry
                available={stored.reviewAvailable}
                className={styles.card}
                actionClassName={styles.secondary}
              />
            ) : null}
            <section
              className={styles.card + " " + styles.simulation}
              aria-labelledby="simulation-entry"
            >
              <p className={styles.eyebrow}>ОТДЕЛЬНЫЙ РЕЖИМ</p>
              <h2 id="simulation-entry">Олимпиадная симуляция</h2>
              <p>4 задачи · 45 минут · без подсказок и баллов</p>
              <Link className={styles.secondary} href="/simulation">
                Открыть симуляцию
              </Link>
            </section>
          </div>
        </section>
      </div>
      <aside
        className={styles["side-column"]}
        aria-label="Прогресс и последние тренировки"
      >
        <HomePracticeProgress subject="mathematics" enabled={!!stored} />
        <section
          className={styles.card + " " + styles.principle}
          aria-labelledby="learner-principle-title"
        >
          <h3 id="learner-principle-title">Сначала — твой ход</h3>
          <p>Подсказка не появляется сама. Сначала попробуй решить задачу.</p>
        </section>
        {stored?.completedLoadError ? (
          <section aria-label="Последняя тренировка" className={styles.card}>
            <h3>Последняя тренировка недоступна</h3>
            <p role="alert">Не удалось проверить сохранённые итоги.</p>
            <button
              type="button"
              className={styles.secondary}
              onClick={onSummaryRetry}
              disabled={summaryRetryPending}
            >
              {summaryRetryPending ? "Проверяем…" : "Повторить"}
            </button>
          </section>
        ) : null}
        {stored?.completed && !stored.completedCourse ? (
          <section
            aria-label="Последняя тренировка"
            className={styles.card + " " + styles.latest}
          >
            <h2>Последняя тренировка</h2>
            <ol>
              {stored.completed.map((result) => (
                <li key={result.problemId}>
                  <strong>{result.problemTitle}</strong>
                  <span>
                    {getPracticeResultLabel(
                      result.summary,
                      result.taskOutcome,
                    ) ?? getPracticeRemainingText(result.summary.outcome)}
                  </span>
                </li>
              ))}
            </ol>
            <Link
              className={styles.secondary}
              href={
                stored.completedSessionId
                  ? "/practice/summary?session=" + stored.completedSessionId
                  : "/practice/summary"
              }
            >
              Посмотреть итоги
            </Link>
          </section>
        ) : null}
      </aside>
    </div>
  );
}

export function HomePracticeProgress({
  subject,
  enabled,
}: {
  subject: PracticeSubject;
  enabled: boolean;
}) {
  return (
    <section
      className={styles.card + " " + styles["progress-card"]}
      aria-labelledby="home-progress-title"
    >
      <h2 id="home-progress-title">Мой прогресс</h2>
      {enabled ? <HomePracticeJourneyLoader /> : null}
      <Link
        className={styles.secondary}
        href={courseHref(subject) + "/progress"}
      >
        {subject !== "mathematics"
          ? `Прогресс ${courseCopy[subject].topic}`
          : "Открыть прогресс"}
      </Link>
    </section>
  );
}

function HomePracticeJourneyLoader() {
  const [totalXp, setTotalXp] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    void readServerPracticeJourney().then(
      (value) => active && setTotalXp(value),
      () => active && setTotalXp(0),
    );
    return () => {
      active = false;
    };
  }, []);

  return totalXp !== null && totalXp > 0 ? (
    <div className={styles["journey-preview"]}>
      <HomePracticeJourney totalXp={totalXp} />
    </div>
  ) : null;
}

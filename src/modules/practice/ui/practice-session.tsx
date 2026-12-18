"use client";

import {
  PRACTICE_COURSES,
  type CoursePracticeSubject,
  type PracticeSubject,
  isCoursePracticeSubject,
} from "../domain/practice-course";
import { SELECTED_PRACTICE_VERSION } from "../application/completed-practice-episode";
import { courseHref } from "./course-routes";
import { plannedCourse } from "./course-presentation";

import {
  captureLearnerStorage,
  currentLocalLearnerOwner,
  LOCAL_IDENTITY_EVENT,
} from "../../learner/local-ownership";

import Link from "next/link";
import { HomeNavigation } from "../../../app/home-navigation";
import { CheckpointFeedback } from "./checkpoint-feedback";
import { KnowledgeSupport } from "../../knowledge-support/ui/knowledge-support";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  revealReasoningCheckpoint,
  revealPracticeHint,
  revealPracticeSolution,
  revealPracticeSolutionAfterSuccess,
  submitReasoningCheckpointOption,
  submitPracticeAnswer,
  readSavedCorePracticeProblems,
  verifyPersistedReasoningCheckpointObservation,
} from "@/app/practice/actions";
import {
  persistPracticeFinishEvidence,
  prepareServerAdaptiveCore,
  prepareCoursePractice,
  prepareSelectedPractice,
  cancelServerCourseStart,
  readServerAdaptiveRecommendation,
  readServerNextUsefulProblem,
  startServerReview,
} from "../../learner/progress-client";

import type {
  LearnerSafePracticeProblem,
  PracticePackProblems,
  RevealedPracticeHint,
  RevealedPracticeSolution,
  RevealedReasoningCheckpoint,
} from "../application/practice-problem-presentation";
import {
  finishPractice,
  getPracticeSummary,
  type PracticeSummary,
} from "../application/practice-state";
import {
  canAttemptReasoningCheckpoint,
  isKnownReasoningCheckpointId,
  type ReasoningCheckpointInterpretation,
  type ReasoningCheckpointObservation,
  type ReasoningCheckpointOptionId,
} from "../application/reasoning-checkpoint";
import {
  createPracticeAnswerState,
  isMultipleChoiceSetAnswerState,
  type PracticeAnswerState,
} from "./practice-answer-state";
import {
  runMultipleChoiceSetSubmission,
  toggleMultipleChoiceSetOption,
} from "./multiple-choice-set-answer-state";
import { MultipleChoiceSetAnswer } from "./multiple-choice-set-answer";
import {
  isFocusHintAvailable,
  isNextStepHintAvailable,
  isSolutionAvailable,
  isStrategyHintAvailable,
  keepNewerPracticeSolution,
  mergeRestoredPracticeHints,
  requestFocusHintReveal,
  requestNextStepHintReveal,
  requestPracticeFinish,
  requestSolutionReveal,
  requestStrategyHintReveal,
  restorePracticePresentation,
  runPracticeHintReveal,
  runPracticeSolutionReveal,
  type SuccessfulHintReveal,
  type SuccessfulSolutionReveal,
} from "./practice-session-state";
import { NoNextPracticeSurface } from "./no-next-practice-surface";
import styles from "./practice-session.module.scss";
import {
  completeServerBackedPracticeSession,
  createPracticeSessionSnapshot,
  type ServerPracticeFinishPayload,
  claimCoursePracticeStart,
  cancelLocalCourseStart,
  practiceExplanationClosesCheckpoint,
  recordPracticeExplanationBeforeCheckpoint,
  PRACTICE_EXPLANATION_CHECKPOINT_KEY,
  promoteCoursePracticeStart,
  isCurrentPracticeFinish,
  readVerifiedPracticeSessionSnapshot,
  type UnfinishedPracticeSessionSnapshot,
  type PracticeTransition,
  readVerifiedLatestCompletedResults,
  restoreAnswerState,
  saveNoNextPracticeSessionSnapshot,
  savePracticeSessionSnapshot,
} from "./practice-session-storage";
import {
  practiceFinishFeedback,
  type PracticeFinishOutcome,
} from "./practice-finish-outcome";
import {
  editShortNumericAnswer,
  runShortNumericAnswerSubmission,
} from "./short-numeric-answer-state";
import { ShortNumericAnswer } from "./short-numeric-answer";
import { TaskBlockText } from "./task-block";
import { TaskShell } from "./task-shell";
import { ProblemMedia } from "./problem-media";
import {
  advancePracticeSession,
  createPracticeSessionResult,
  finishPracticeSession,
  isPracticeProblemNavigationComplete,
  isPracticeProblemSkipAvailable,
  requestPracticeSkip,
  skipFinalPracticeSession,
  startCorePracticeSession,
  CORE_PRACTICE_LENGTHS,
  type CorePracticeLength,
  startPackPracticeSession,
  startAdaptivePracticeSession,
  isFixedPracticeSession,
  practiceSessionLength,
  type ActivePracticeSessionState,
  type FinishedPracticeSessionState,
  type PracticeSessionResult,
} from "./fixed-practice-session-state";
import {
  packIdFromProblemIds,
  packById,
  type PackId,
} from "../application/completed-practice-episode";
import { PracticeTransitionEntry } from "./practice-transition-entry";
import {
  getUnfinishedPracticePosition,
  getUnfinishedPracticeLabel,
} from "./unfinished-practice-label";
import navigationStyles from "../../../app/page.module.scss";
import { ensureServerProgressImported } from "./server-progress-import";
import { savePracticeSubjectPreference } from "./practice-subject-preference";

type PracticeSessionProps = Readonly<{
  problems: readonly [
    LearnerSafePracticeProblem,
    LearnerSafePracticeProblem,
    LearnerSafePracticeProblem,
  ];
  packs?: PracticePackProblems;
  startPackId?: PackId;
  transferProblem?: LearnerSafePracticeProblem;
  parrotsProblem?: LearnerSafePracticeProblem;
  pagesProblem?: LearnerSafePracticeProblem;
  startTransferProblemId?:
    | "brothers-ages-products"
    | "parrots-guaranteed-colors"
    | "pages-without-digit-one";
  startMode?: "core" | "transfer" | "pack" | "review";
  adaptiveCoreEnabled?: boolean;
  checkpointFeedbackEnabled?: boolean;
  courseAdmission?: boolean;
  admissions?: true;
  startCourse?: CoursePracticeSubject;
  workspaceCourse?: PracticeSubject;
  resumeOnly?: boolean;
  selectedProblemId?: string;
}>;

export function getActivePracticeProblem(
  session: ActivePracticeSessionState,
  problems: PracticeSessionProps["problems"],
  transferProblem: PracticeSessionProps["transferProblem"],
  parrotsProblem: PracticeSessionProps["parrotsProblem"],
  pagesProblem?: PracticeSessionProps["pagesProblem"],
  packs?: PracticeSessionProps["packs"],
  plannedProblems?: readonly LearnerSafePracticeProblem[],
): LearnerSafePracticeProblem | null {
  if (isFixedPracticeSession(session)) {
    if (session.mode !== "pack") {
      if (session.plan && session.plan.version !== 1) {
        const id = session.plan.problemIds[session.activeProblemIndex];
        return (
          plannedProblems?.find((problem) => problem.problemId === id) ?? null
        );
      }
      const id = session.problemIds?.[session.activeProblemIndex];
      if (!id) return problems[session.activeProblemIndex] ?? null;
      return (
        problems.find((problem) => problem.problemId === id) ??
        Object.values(packs ?? {})
          .flat()
          .find((problem) => problem.problemId === id) ??
        null
      );
    }
    const packId = packIdFromProblemIds(session.problemIds ?? []);
    return packId
      ? (packs?.[packId]?.[session.activeProblemIndex] ?? null)
      : null;
  }
  if (session.mode === "review")
    return { ...problems[0], reasoningCheckpoint: undefined };
  const problem =
    session.problemId === "parrots-guaranteed-colors"
      ? parrotsProblem
      : session.problemId === "pages-without-digit-one"
        ? pagesProblem
        : transferProblem;
  if (!problem || problem.problemId !== session.problemId) return null;
  return problem;
}

type PracticeProblemEpisodeProps = Readonly<{
  position?: string;
  course?: PracticeSubject;
  selfSelected?: boolean;
  review?: boolean;
  checkpointFeedbackEnabled?: boolean;
  sessionId: string;
  problem: LearnerSafePracticeProblem;
  hasNextProblem: boolean;
  focusHeadingOnMount: boolean;
  completionLatch: { current: boolean };
  onFinish: (
    summary: PracticeSummary,
    answer: PracticeAnswerState,
    observation: ReasoningCheckpointObservation | null,
  ) => Promise<PracticeFinishOutcome>;
  onNextProblem: (
    summary: PracticeSummary,
    answer: PracticeAnswerState,
    observation: ReasoningCheckpointObservation | null,
  ) => Promise<boolean>;
  onSkip: (summary: PracticeSummary) => Promise<boolean>;
  onPause: (
    answer: PracticeAnswerState,
    observation: ReasoningCheckpointObservation | null,
  ) => Promise<boolean>;
  onStableChange: (
    answer: PracticeAnswerState,
    observation: ReasoningCheckpointObservation | null,
  ) => Promise<boolean>;
  onExplanationOpened: () => Promise<boolean>;
  onCheckpointAssessed: (
    answer: PracticeAnswerState,
    observation: ReasoningCheckpointObservation,
  ) => Promise<boolean>;
  initialAnswerState: PracticeAnswerState;
  initialCheckpointObservation: ReasoningCheckpointObservation | null;
  initialCheckpointInterpretation: ReasoningCheckpointInterpretation | null;
}>;

const DIRTY_FINISH_MESSAGE =
  "Ответ ещё не отправлен. Завершить тренировку и удалить его?";
const DIRTY_NEXT_MESSAGE =
  "Ответ ещё не отправлен. Перейти к следующей задаче и удалить его?";
const DIRTY_SKIP_MESSAGE =
  "Ответ ещё не отправлен. Пропустить задачу и удалить его?";
const HINT_REVEAL_ERROR_MESSAGE =
  "Не удалось открыть подсказку. Попробуй ещё раз.";
const SOLUTION_REVEAL_ERROR_MESSAGE =
  "Не удалось открыть решение. Попробуй ещё раз.";

export function PracticeHintRevealError() {
  return (
    <p aria-atomic="true" className={styles["hint-error"]} role="alert">
      {HINT_REVEAL_ERROR_MESSAGE}
    </p>
  );
}

export function PracticeSolutionRevealError() {
  return (
    <p aria-atomic="true" className={styles["hint-error"]} role="alert">
      {SOLUTION_REVEAL_ERROR_MESSAGE}
    </p>
  );
}

export function PracticeFinishPrompt({
  disabled,
  onFinish,
}: Readonly<{ disabled: boolean; onFinish: () => void }>) {
  return (
    <div className={styles["finish-prompt"]}>
      <p>
        Готово с этой задачей. Можно завершить тренировку и посмотреть итоги.
      </p>
      <button
        className={styles["next-action"]}
        disabled={disabled}
        onClick={onFinish}
        type="button"
      >
        Завершить тренировку
      </button>
    </div>
  );
}

export async function savePracticeSessionWhileActive(
  completionLatch: { current: boolean },
  session: ActivePracticeSessionState,
  answer: PracticeAnswerState,
  storage?: Storage,
  observation?: ReasoningCheckpointObservation | null,
): Promise<boolean> {
  return (
    !completionLatch.current &&
    (await savePracticeSessionSnapshot(
      session,
      answer,
      storage,
      observation ?? undefined,
    ))
  );
}

export async function finishPracticeSessionAndNavigate(
  completionLatch: { current: boolean },
  session: ActivePracticeSessionState | FinishedPracticeSessionState,
  answer: PracticeAnswerState | null,
  results: readonly PracticeSessionResult[],
  navigate: () => void,
  storage?: Storage,
): Promise<PracticeFinishOutcome> {
  let outcome: PracticeFinishOutcome = "outcome-unknown";
  try {
    storage ??= captureLearnerStorage();
    const owner = currentLocalLearnerOwner();
    if (completionLatch.current) return "blocked";
    if (!(await isCurrentPracticeFinish(session, answer, results, storage)))
      return "blocked";
    let importedLegacyFinish: string | null;
    try {
      importedLegacyFinish = await ensureServerProgressImported(storage);
    } catch {
      return "outcome-unknown";
    }
    if (importedLegacyFinish === session.sessionId) {
      outcome = "reconciliation-pending";
      storage.getItem("olympiad-trainer:practice-session");
      completionLatch.current = true;
      navigate();
      return "completed";
    }
    const persist = (request: ServerPracticeFinishPayload) =>
      request.episodeFacts
        ? persistPracticeFinishEvidence(
            request.sessionId,
            request.contributions,
            request.adaptiveFacts,
            {
              mode: request.episodeMode,
              facts: request.episodeFacts,
            },
            owner,
            request.version,
          )
        : request.adaptiveFacts
          ? persistPracticeFinishEvidence(
              request.sessionId,
              request.contributions,
              request.adaptiveFacts,
              undefined,
              owner,
            )
          : persistPracticeFinishEvidence(
              request.sessionId,
              request.contributions,
              undefined,
              undefined,
              owner,
            );
    outcome = await completeServerBackedPracticeSession(
      session,
      answer,
      results,
      storage,
      persist,
    );
    if (outcome !== "completed") return outcome;
    outcome = "reconciliation-pending";
    storage.getItem("olympiad-trainer:practice-session");
    completionLatch.current = true;
    navigate();
    return "completed";
  } catch {
    return outcome;
  }
}

type CoreStart = Readonly<{
  length: CorePracticeLength;
  kind: "adaptive" | "fixed";
}>;

function PracticeLengthSelector({
  adaptive,
  failed,
  initialLength = 5,
  onStart,
}: {
  adaptive: boolean;
  failed: boolean;
  initialLength?: CorePracticeLength;
  onStart: (request: CoreStart) => void;
}) {
  const [length, setLength] = useState<CorePracticeLength>(initialLength);
  return (
    <main className={`${navigationStyles.chooser} ${styles["length-page"]}`}>
      <HomeNavigation current="Тренировка" />
      <header className={navigationStyles.introduction}>
        <h1>Тренировка</h1>
        <p>Выбери, сколько задач хочешь решить. Можно закончить раньше.</p>
      </header>
      <form
        className={styles["length-form"]}
        onSubmit={(event) => {
          event.preventDefault();
          onStart({ length, kind: adaptive ? "adaptive" : "fixed" });
        }}
      >
        <fieldset>
          <legend>Сколько задач?</legend>
          <div className={styles["length-options"]}>
            {CORE_PRACTICE_LENGTHS.map((option) => (
              <label key={option}>
                <input
                  type="radio"
                  name="practice-length"
                  value={option}
                  checked={length === option}
                  onChange={() => setLength(option)}
                />
                <span>
                  <strong>{option}</strong> {option === 3 ? "задачи" : "задач"}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {failed ? (
          <p className={styles["length-error"]} role="alert">
            Не удалось подобрать задачи. Попробуй ещё раз или начни без подбора.
          </p>
        ) : null}
        <div className={styles["length-actions"]}>
          <button className={navigationStyles.primary} type="submit">
            {adaptive
              ? failed
                ? "Повторить подбор"
                : "Подобрать задачи"
              : "Начать тренировку"}
          </button>
          {adaptive ? (
            <button
              className={navigationStyles.secondary}
              type="button"
              onClick={() => onStart({ length, kind: "fixed" })}
            >
              Начать без подбора
            </button>
          ) : null}
        </div>
      </form>
    </main>
  );
}

export function PracticeSession({
  problems,
  packs,
  startPackId = "pack-a",
  transferProblem,
  parrotsProblem,
  pagesProblem,
  startTransferProblemId = "brothers-ages-products",
  startMode = "core",
  adaptiveCoreEnabled = false,
  checkpointFeedbackEnabled = false,
  courseAdmission = false,
  admissions,
  startCourse,
  workspaceCourse,
  resumeOnly = false,
  selectedProblemId,
}: PracticeSessionProps) {
  const adaptiveProblem =
    startTransferProblemId === "parrots-guaranteed-colors"
      ? (parrotsProblem ?? problems[0])
      : startTransferProblemId === "pages-without-digit-one"
        ? (pagesProblem ?? problems[0])
        : (transferProblem ?? problems[0]);
  const router = useRouter();
  const homeHref =
    workspaceCourse && !admissions ? courseHref(workspaceCourse) : "/";
  const [learnerStorage] = useState(() =>
    typeof window === "undefined" ? undefined : captureLearnerStorage(),
  );
  const completionLatch = useRef(false);
  const noNextMutationGate = useRef(false);
  const [noNextMutationPending, setNoNextMutationPending] = useState(false);
  const [completionPending, setCompletionPending] = useState(false);
  const [noNextStorageError, setNoNextStorageError] = useState(false);
  const [noNextFinishOutcome, setNoNextFinishOutcome] = useState<Exclude<
    PracticeFinishOutcome,
    "completed"
  > | null>(null);
  const [missingResume, setMissingResume] = useState(false);
  const [packConflict, setPackConflict] =
    useState<UnfinishedPracticeSessionSnapshot | null>(null);
  const conflictHeadingRef = useRef<HTMLHeadingElement>(null);
  const [transitionConflict, setTransitionConflict] = useState<{
    snapshot: UnfinishedPracticeSessionSnapshot | null;
    transition?: PracticeTransition;
  } | null>(null);
  const [courseStartError, setCourseStartError] =
    useState<PracticeSubject | null>(null);
  const [cancelSessionId, setCancelSessionId] = useState<string | null>(null);
  const [cancelPending, setCancelPending] = useState(false);
  const [restoreError, setRestoreError] = useState(false);
  const [unsupportedState, setUnsupportedState] = useState(false);
  const [adaptiveUnavailable, setAdaptiveUnavailable] = useState(false);
  const [packUnavailable, setPackUnavailable] = useState(false);
  const [reviewUnavailable, setReviewUnavailable] = useState(false);
  const [restoreRetry, setRestoreRetry] = useState(0);
  const [chooseLength, setChooseLength] = useState(false);
  const [requestedStart, setRequestedStart] = useState<CoreStart | null>(null);
  const [adaptivePlanError, setAdaptivePlanError] = useState(false);
  const [focusNextProblem, setFocusNextProblem] = useState(false);
  const restoreHeadingRef = useRef<HTMLHeadingElement>(null);
  const unavailableHeadingRef = useRef<HTMLHeadingElement>(null);
  const [loaded, setLoaded] = useState<
    | {
        session: ActivePracticeSessionState;
        plannedProblems?: readonly LearnerSafePracticeProblem[];
        answer: PracticeAnswerState;
        observation: ReasoningCheckpointObservation | null;
        interpretation: ReasoningCheckpointInterpretation | null;
      }
    | { session: FinishedPracticeSessionState }
    | null
  >(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setPackConflict(null);
      void readVerifiedPracticeSessionSnapshot(
        verifyPersistedReasoningCheckpointObservation,
        learnerStorage,
      )
        .then(async ({ value: snapshot, interpretation, transition }) => {
          if (!active) return;
          const savedCourse = snapshot
            ? ("plan" in snapshot && plannedCourse(snapshot.plan)) ||
              "mathematics"
            : transition?.subject;
          const requestedWorkspace = workspaceCourse ?? startCourse;
          if (
            savedCourse &&
            ((requestedWorkspace && savedCourse !== requestedWorkspace) ||
              (selectedProblemId !== undefined &&
                (snapshot
                  ? !("plan" in snapshot) ||
                    snapshot.plan?.version !== SELECTED_PRACTICE_VERSION ||
                    snapshot.plan.problemIds[0] !== selectedProblemId
                  : transition?.selectedProblemId !== selectedProblemId)))
          ) {
            setTransitionConflict({ snapshot, transition });
            return;
          }
          if (snapshot && startMode === "pack") {
            const savedPackId =
              snapshot.mode === "pack"
                ? packIdFromProblemIds(
                    "status" in snapshot
                      ? snapshot.completedResults.map(
                          (result) => result.problemId,
                        )
                      : snapshot.problemIds,
                  )
                : null;
            if (savedPackId !== startPackId) {
              setPackConflict(snapshot);
              return;
            }
          }
          if (snapshot && "status" in snapshot) {
            setLoaded({ session: snapshot });
            return;
          }
          if (
            !snapshot &&
            startMode !== "core" &&
            (transition?.startingCourse || transition?.pending)
          ) {
            setTransitionConflict({ snapshot, transition });
            return;
          }
          if (!snapshot && resumeOnly) {
            if (transition) setTransitionConflict({ snapshot, transition });
            else setMissingResume(true);
            return;
          }
          let courseStart:
            | Awaited<
                | ReturnType<typeof prepareCoursePractice>
                | ReturnType<typeof prepareSelectedPractice>
              >
            | undefined;
          let courseSessionId: string | undefined;
          const selectedStart =
            transition?.selectedProblemId ?? selectedProblemId;
          const requestedCourse = transition?.startingCourse
            ? transition.subject
            : selectedStart !== undefined
              ? workspaceCourse
              : startCourse;
          if (!snapshot && startMode === "core" && requestedCourse) {
            if (transition?.pending) throw new Error("Finish is unresolved.");
            try {
              if (!transition?.startingCourse && !courseAdmission)
                throw new Error("Course Practice start is unavailable.");
              const claimed = await claimCoursePracticeStart(
                requestedCourse,
                learnerStorage,
                admissions,
                selectedStart,
              );
              courseSessionId = claimed.sessionId;
              await ensureServerProgressImported(learnerStorage);
              if (selectedStart !== undefined) {
                courseStart = await prepareSelectedPractice(
                  courseSessionId,
                  requestedCourse,
                  selectedStart,
                  learnerStorage,
                );
              } else if (isCoursePracticeSubject(requestedCourse)) {
                courseStart = await prepareCoursePractice(
                  courseSessionId,
                  requestedCourse,
                  learnerStorage,
                  claimed.admissions,
                );
              } else {
                throw new Error("Invalid Practice start.");
              }
            } catch {
              if (!active) return;
              const concurrent = await readVerifiedPracticeSessionSnapshot(
                verifyPersistedReasoningCheckpointObservation,
                learnerStorage,
              ).catch(() => null);
              if (
                active &&
                (concurrent?.value ||
                  (concurrent?.transition?.startingCourse &&
                    (concurrent.transition.subject !== requestedCourse ||
                      concurrent.transition.selectedProblemId !==
                        selectedStart)))
              ) {
                setRestoreRetry((value) => value + 1);
                return;
              }
              if (active) {
                setCourseStartError(requestedCourse);
                setCancelSessionId(courseSessionId ?? null);
              }
              return;
            }
          }
          if (
            !snapshot &&
            !courseStart &&
            startMode === "core" &&
            requestedStart === null
          ) {
            setChooseLength(true);
            return;
          }
          if (!snapshot && startMode === "transfer") {
            await ensureServerProgressImported(learnerStorage);
            const recommendation = await readServerNextUsefulProblem();
            if (!active) return;
            if (recommendation?.problemId !== startTransferProblemId) {
              if (active) setAdaptiveUnavailable(true);
              return;
            }
          }
          let prepared:
            | Extract<
                Awaited<ReturnType<typeof prepareServerAdaptiveCore>>,
                { status: "ready" }
              >
            | undefined;
          if (
            !snapshot &&
            startMode === "core" &&
            requestedStart?.kind === "adaptive"
          ) {
            try {
              await ensureServerProgressImported(learnerStorage);
              const candidate = await prepareServerAdaptiveCore(
                requestedStart.length,
              );
              if (!active) return;
              if (candidate.status !== "ready") {
                setAdaptivePlanError(true);
                return;
              }
              prepared = candidate;
            } catch {
              if (active) setAdaptivePlanError(true);
              return;
            }
          }
          let session: ActivePracticeSessionState = snapshot
            ? ({
                sessionId: snapshot.sessionId,
                ...("mode" in snapshot && snapshot.mode !== "pack"
                  ? {
                      mode: snapshot.mode,
                      problemId: snapshot.problemIds[0],
                    }
                  : snapshot.mode === "pack"
                    ? { mode: "pack" as const, problemIds: snapshot.problemIds }
                    : {
                        problemIds: snapshot.problemIds,
                        ...("plan" in snapshot && snapshot.plan
                          ? { plan: snapshot.plan }
                          : {}),
                      }),
                activeProblemIndex: snapshot.activeProblemIndex,
                completedResults: snapshot.completedResults,
              } as ActivePracticeSessionState)
            : startMode === "transfer"
              ? startAdaptivePracticeSession(startTransferProblemId)
              : startMode === "pack"
                ? startPackPracticeSession(startPackId)
                : courseStart
                  ? {
                      sessionId: courseSessionId!,
                      plan: courseStart.plan,
                      problemIds: courseStart.plan.problemIds,
                      activeProblemIndex: 0,
                      completedResults: [],
                    }
                  : prepared
                    ? {
                        sessionId: crypto.randomUUID(),
                        plan: prepared.plan,
                        problemIds: prepared.plan.problemIds,
                        activeProblemIndex: 0,
                        completedResults: [],
                      }
                    : startCorePracticeSession(requestedStart?.length ?? 5);
          if (!snapshot && startMode === "review") {
            await ensureServerProgressImported(learnerStorage);
            const sessionId = await startServerReview();
            if (!sessionId) {
              if (active) setReviewUnavailable(true);
              return;
            }
            session = {
              sessionId,
              mode: "review",
              problemId: "coinciding-seats",
              activeProblemIndex: 0,
              completedResults: [],
            };
          }
          const startingPackProblems = packs?.[startPackId];
          if (!snapshot && startMode === "pack" && !startingPackProblems) {
            if (active) setRestoreError(true);
            return;
          }
          const plannedProblems =
            courseStart?.problems ??
            prepared?.problems ??
            (isFixedPracticeSession(session) &&
            session.plan &&
            session.plan.version !== 1
              ? plannedCourse(session.plan)
                ? await readSavedCorePracticeProblems(
                    session.plan,
                    session.sessionId,
                  )
                : await readSavedCorePracticeProblems(session.plan)
              : undefined);
          const answer = snapshot
            ? restoreAnswerState(snapshot)
            : createPracticeAnswerState(
                startMode === "transfer"
                  ? adaptiveProblem
                  : startMode === "pack"
                    ? (startingPackProblems?.[0] ?? problems[0])
                    : (plannedProblems?.[0] ?? problems[0]),
              );
          if (!snapshot && startMode === "pack") {
            await ensureServerProgressImported(learnerStorage);
            const [availability, completed] = await Promise.all([
              readServerAdaptiveRecommendation(),
              readVerifiedLatestCompletedResults(
                verifyPersistedReasoningCheckpointObservation,
                learnerStorage,
              ),
            ]);
            if (
              !availability.hasPracticeHistory &&
              (!completed.value || plannedCourse(completed.plan))
            ) {
              if (active) setPackUnavailable(true);
              return;
            }
          }
          if (!active) return;
          if (
            !snapshot &&
            !(await (courseStart
              ? promoteCoursePracticeStart(session, answer, learnerStorage)
              : createPracticeSessionSnapshot(session, answer, learnerStorage)))
          ) {
            if (active) {
              if (courseStart) setRestoreRetry((value) => value + 1);
              else setRestoreError(true);
            }
            return;
          }
          if (!active) return;
          if (courseStart && (startCourse || selectedProblemId))
            savePracticeSubjectPreference(courseStart.plan.subject);
          setLoaded({
            session,
            plannedProblems,
            answer,
            observation: snapshot?.reasoningCheckpointObservation ?? null,
            interpretation,
          });
          if (
            selectedStart !== undefined ||
            requestedStart !== null ||
            (snapshot && snapshot.activeProblemIndex > 0)
          )
            setFocusNextProblem(true);
        })
        .catch((error: unknown) => {
          if (active) {
            if (
              error instanceof Error &&
              error.name === "UnsupportedPracticeStateError"
            )
              setUnsupportedState(true);
            else setRestoreError(true);
          }
        });
    });
    return () => {
      active = false;
    };
  }, [
    learnerStorage,
    admissions,
    courseAdmission,
    startCourse,
    workspaceCourse,
    resumeOnly,
    selectedProblemId,
    restoreRetry,
    requestedStart,
    problems,
    packs,
    startPackId,
    adaptiveProblem,
    startMode,
    startTransferProblemId,
  ]);

  useEffect(() => {
    if (packConflict || transitionConflict) conflictHeadingRef.current?.focus();
  }, [packConflict, transitionConflict]);

  useEffect(() => {
    if (!packConflict) return;
    const recheck = () => {
      setPackConflict(null);
      setRestoreRetry((value) => value + 1);
    };
    window.addEventListener("storage", recheck);
    window.addEventListener("focus", recheck);
    window.addEventListener(LOCAL_IDENTITY_EVENT, recheck);
    return () => {
      window.removeEventListener("storage", recheck);
      window.removeEventListener("focus", recheck);
      window.removeEventListener(LOCAL_IDENTITY_EVENT, recheck);
    };
  }, [packConflict]);

  const retryRestore = () => {
    setChooseLength(false);
    setRequestedStart(null);
    setAdaptivePlanError(false);
    setTransitionConflict(null);
    setCourseStartError(null);
    setCancelSessionId(null);
    setRestoreError(false);
    setUnsupportedState(false);
    setAdaptiveUnavailable(false);
    setRestoreRetry((value) => value + 1);
  };

  useEffect(() => {
    if (restoreError || unsupportedState || missingResume)
      restoreHeadingRef.current?.focus();
    if (reviewUnavailable || packUnavailable || adaptiveUnavailable)
      unavailableHeadingRef.current?.focus();
  }, [
    restoreError,
    unsupportedState,
    missingResume,
    reviewUnavailable,
    packUnavailable,
    adaptiveUnavailable,
  ]);

  if (missingResume)
    return (
      <main className={styles["state-page"]}>
        <h1 ref={restoreHeadingRef} tabIndex={-1}>
          Нет сохранённой тренировки
        </h1>
        <Link className={navigationStyles.primary} href={homeHref}>
          К обзору курса
        </Link>
      </main>
    );

  if (unsupportedState)
    return (
      <main className={styles["state-page"]}>
        <h1 ref={restoreHeadingRef} tabIndex={-1}>
          Тренировка из более новой версии
        </h1>
        <p role="status">
          Сохранённая тренировка не поддерживается этой версией. Данные
          сохранены. Вернись к более новой версии, чтобы продолжить её.
        </p>
        <button
          className={navigationStyles.primary}
          onClick={retryRestore}
          type="button"
        >
          Проверить снова
        </button>
        <Link className={navigationStyles.secondary} href={homeHref}>
          На главную
        </Link>
      </main>
    );

  if (packConflict)
    return (
      <main className={styles["state-page"]}>
        <h1 ref={conflictHeadingRef} tabIndex={-1}>
          Сначала закончим текущую тренировку
        </h1>
        <p>{getUnfinishedPracticePosition(packConflict)}</p>
        <p>Текущая тренировка: {getUnfinishedPracticeLabel(packConflict)}.</p>
        <p>Выбранный набор: {packById(startPackId)!.name}.</p>
        <p>
          Чтобы начать выбранный набор, открой текущую тренировку и нажми
          «Завершить». Затем можно выбрать другой набор.
        </p>
        <Link className={navigationStyles.primary} href="/practice">
          Открыть текущую тренировку
        </Link>
        <Link className={navigationStyles.secondary} href="/practice/choose">
          Вернуться к наборам
        </Link>
        <Link className={navigationStyles["text-link"]} href={homeHref}>
          На главную
        </Link>
      </main>
    );

  if (adaptiveUnavailable)
    return (
      <main className={styles["state-page"]}>
        <h1 ref={unavailableHeadingRef} tabIndex={-1}>
          Предложение изменилось
        </h1>
        <p role="status">
          Эта задача сейчас не предлагается. Можно проверить следующее действие
          на главной.
        </p>
        <button
          className={navigationStyles.primary}
          type="button"
          onClick={retryRestore}
        >
          Проверить ещё раз
        </button>
        <Link className={navigationStyles.secondary} href={homeHref}>
          На главную
        </Link>
        <Link className={navigationStyles["text-link"]} href="/practice/choose">
          Выбрать набор
        </Link>
      </main>
    );

  if (transitionConflict)
    return (
      <main className={styles["state-page"]}>
        <h1 ref={conflictHeadingRef} tabIndex={-1}>
          Сначала открой текущую тренировку
        </h1>
        {transitionConflict.snapshot && (
          <p>{getUnfinishedPracticePosition(transitionConflict.snapshot)}</p>
        )}
        {transitionConflict.transition ? (
          <PracticeTransitionEntry {...transitionConflict.transition} />
        ) : (
          <Link
            className={navigationStyles.primary}
            href={
              selectedProblemId &&
              workspaceCourse &&
              transitionConflict.snapshot &&
              (("plan" in transitionConflict.snapshot &&
                plannedCourse(transitionConflict.snapshot.plan)) ||
                "mathematics") === workspaceCourse
                ? `${courseHref(workspaceCourse)}/practice?resume=1`
                : "/practice"
            }
          >
            Продолжить сохранённую тренировку
          </Link>
        )}
      </main>
    );

  if (courseStartError)
    return (
      <main className={styles["state-page"]}>
        <HomeNavigation
          current={`${PRACTICE_COURSES[courseStartError].label} · 5 класс`}
        />
        <h1>Не удалось начать тренировку</h1>
        <p role="alert">
          Проверь, доступно ли хранилище браузера, и повтори попытку.
        </p>
        <button
          className={navigationStyles.primary}
          disabled={cancelPending}
          onClick={retryRestore}
          type="button"
        >
          Повторить
        </button>
        {cancelSessionId && (
          <button
            className={navigationStyles.secondary}
            disabled={cancelPending}
            type="button"
            onClick={async () => {
              if (cancelPending) return;
              setCancelPending(true);
              try {
                if (
                  await cancelLocalCourseStart(
                    cancelSessionId,
                    learnerStorage,
                    cancelServerCourseStart,
                  )
                )
                  router.push(homeHref);
                else retryRestore();
              } catch {
                setCourseStartError(courseStartError);
              } finally {
                setCancelPending(false);
              }
            }}
          >
            Отменить начало тренировки
          </button>
        )}
      </main>
    );

  if (restoreError)
    return (
      <main className={styles["state-page"]}>
        <h1 ref={restoreHeadingRef} tabIndex={-1}>
          Тренировка недоступна
        </h1>
        <p role="alert">Не удалось проверить сохранённую тренировку.</p>
        <button
          className={navigationStyles.primary}
          onClick={retryRestore}
          type="button"
        >
          Повторить
        </button>
        <Link className={navigationStyles.secondary} href={homeHref}>
          На главную
        </Link>
      </main>
    );

  if (reviewUnavailable)
    return (
      <main className={styles["state-page"]}>
        <h1 ref={unavailableHeadingRef} tabIndex={-1}>
          Повторная попытка недоступна
        </h1>
        <p>Пока нет подходящей завершённой тренировки для повторной попытки.</p>
        <Link className={navigationStyles.primary} href="/progress">
          Посмотреть прогресс
        </Link>
      </main>
    );

  if (packUnavailable)
    return (
      <main className={styles["state-page"]}>
        <h1 ref={unavailableHeadingRef} tabIndex={-1}>
          Дополнительная практика недоступна
        </h1>
        <p>Сначала заверши первую тренировку.</p>
        <Link className={navigationStyles.primary} href="/practice">
          Начать тренировку
        </Link>
      </main>
    );

  if (
    startMode === "core" &&
    chooseLength &&
    (requestedStart === null || adaptivePlanError) &&
    !loaded
  ) {
    return (
      <PracticeLengthSelector
        adaptive={adaptiveCoreEnabled}
        failed={adaptivePlanError}
        initialLength={requestedStart?.length}
        onStart={(request) => {
          setAdaptivePlanError(false);
          setRequestedStart((pending) =>
            adaptivePlanError ? request : (pending ?? request),
          );
        }}
      />
    );
  }

  if (!loaded) {
    return (
      <main aria-busy="true" className={styles["state-page"]} role="status">
        Загружаем тренировку…
      </main>
    );
  }

  if (completionPending) {
    return (
      <main aria-busy="true" className={styles["state-page"]} role="status">
        Открываем итоги тренировки…
      </main>
    );
  }

  if (!("answer" in loaded)) {
    const noNextSession = loaded.session;
    return (
      <NoNextPracticeSurface
        course={
          "plan" in noNextSession
            ? plannedCourse(noNextSession.plan)
            : undefined
        }
        pending={noNextMutationPending}
        onFinish={() => {
          if (completionLatch.current || noNextMutationGate.current) return;
          noNextMutationGate.current = true;
          setNoNextMutationPending(true);
          void finishPracticeSessionAndNavigate(
            completionLatch,
            noNextSession,
            null,
            noNextSession.completedResults,
            () => {
              setCompletionPending(true);
              router.push(
                `/practice/summary?session=${noNextSession.sessionId}`,
              );
            },
            learnerStorage,
          ).then((outcome) => {
            if (outcome !== "completed") {
              setNoNextFinishOutcome(outcome);
              setNoNextStorageError(true);
              noNextMutationGate.current = false;
              setNoNextMutationPending(false);
            }
          });
        }}
        onPause={() => {
          if (completionLatch.current || noNextMutationGate.current) return;
          noNextMutationGate.current = true;
          setNoNextMutationPending(true);
          void saveNoNextPracticeSessionSnapshot(
            noNextSession,
            learnerStorage,
          ).then((saved) => {
            if (saved) router.push(homeHref);
            else {
              setNoNextStorageError(true);
              noNextMutationGate.current = false;
              setNoNextMutationPending(false);
            }
          });
        }}
        storageError={noNextStorageError}
        finishOutcome={noNextFinishOutcome}
      />
    );
  }

  const { session: sessionState, plannedProblems } = loaded;
  const resolveProblem = (session: ActivePracticeSessionState) =>
    getActivePracticeProblem(
      session,
      problems,
      transferProblem,
      parrotsProblem,
      pagesProblem,
      packs,
      plannedProblems,
    );
  const activeProblem = resolveProblem(sessionState);
  if (!activeProblem)
    return (
      <main className={styles["state-page"]}>
        <h1 ref={restoreHeadingRef} tabIndex={-1}>
          Тренировка недоступна
        </h1>
        <p role="alert">Не удалось проверить сохранённую тренировку.</p>
        <button
          className={navigationStyles.primary}
          onClick={retryRestore}
          type="button"
        >
          Повторить
        </button>
        <Link className={navigationStyles.secondary} href={homeHref}>
          На главную
        </Link>
      </main>
    );
  const restoredProblem = activeProblem;

  async function handleNextProblem(
    summary: PracticeSummary,
    answer: PracticeAnswerState,
    observation: ReasoningCheckpointObservation | null,
  ) {
    if (completionLatch.current) return false;
    const firstCorrectSubmissionCount = observation
      ? answer.practice.submissions.findIndex(
          (submission) => submission.outcome === "correct",
        ) + 1
      : undefined;
    const result = createPracticeSessionResult(
      restoredProblem,
      summary,
      undefined,
      observation ?? undefined,
      firstCorrectSubmissionCount,
    );
    const nextSession = isFixedPracticeSession(sessionState)
      ? advancePracticeSession(sessionState, result)
      : null;

    if (!nextSession) return false;
    const nextProblem = resolveProblem(nextSession);
    if (!nextProblem) return false;
    const nextAnswer = createPracticeAnswerState(nextProblem);
    if (
      !(await savePracticeSessionSnapshot(
        nextSession,
        nextAnswer,
        learnerStorage,
      ))
    )
      return false;
    setLoaded({
      session: nextSession,
      plannedProblems,
      answer: nextAnswer,
      observation: null,
      interpretation: null,
    });
    setFocusNextProblem(true);
    return true;
  }

  function handleFinish(
    summary: PracticeSummary,
    answer: PracticeAnswerState,
    observation: ReasoningCheckpointObservation | null,
  ) {
    const firstCorrectSubmissionCount = observation
      ? answer.practice.submissions.findIndex(
          (submission) => submission.outcome === "correct",
        ) + 1
      : undefined;
    const result = createPracticeSessionResult(
      restoredProblem,
      summary,
      undefined,
      observation ?? undefined,
      firstCorrectSubmissionCount,
    );
    const results = isFixedPracticeSession(sessionState)
      ? finishPracticeSession(sessionState, result)
      : [result];
    return finishPracticeSessionAndNavigate(
      completionLatch,
      sessionState,
      answer,
      results,
      () => {
        setCompletionPending(true);
        router.push(`/practice/summary?session=${sessionState.sessionId}`);
      },
      learnerStorage,
    );
  }

  async function handleSkip(summary: PracticeSummary): Promise<boolean> {
    if (completionLatch.current) return false;
    const result = createPracticeSessionResult(
      restoredProblem,
      summary,
      "skipped",
    );
    const nextSession = isFixedPracticeSession(sessionState)
      ? advancePracticeSession(sessionState, result)
      : null;

    if (nextSession) {
      const nextProblem = resolveProblem(nextSession);
      if (!nextProblem) return false;
      const answer = createPracticeAnswerState(nextProblem);
      if (
        !(await savePracticeSessionSnapshot(
          nextSession,
          answer,
          learnerStorage,
        ))
      )
        return false;
      setLoaded({
        session: nextSession,
        plannedProblems,
        answer,
        observation: null,
        interpretation: null,
      });
      setFocusNextProblem(true);
      return true;
    }

    const noNextSession: FinishedPracticeSessionState | null =
      isFixedPracticeSession(sessionState)
        ? skipFinalPracticeSession(sessionState, result)
        : {
            sessionId: sessionState.sessionId,
            mode: sessionState.mode,
            status: "no-next",
            completedResults: [result],
          };
    if (
      !noNextSession ||
      !(await saveNoNextPracticeSessionSnapshot(noNextSession, learnerStorage))
    )
      return false;
    setLoaded({ session: noNextSession });
    return true;
  }

  async function handlePause(
    answer: PracticeAnswerState,
    observation: ReasoningCheckpointObservation | null,
  ) {
    if (
      !(await savePracticeSessionWhileActive(
        completionLatch,
        sessionState,
        answer,
        learnerStorage,
        observation,
      ))
    )
      return false;
    router.push(homeHref);
    return true;
  }

  return (
    <PracticeProblemEpisode
      position={
        isFixedPracticeSession(sessionState)
          ? `Задача ${sessionState.activeProblemIndex + 1} из ${practiceSessionLength(sessionState)}`
          : undefined
      }
      sessionId={sessionState.sessionId}
      completionLatch={completionLatch}
      focusHeadingOnMount={focusNextProblem}
      hasNextProblem={
        isFixedPracticeSession(sessionState) &&
        sessionState.activeProblemIndex <
          practiceSessionLength(sessionState) - 1
      }
      key={activeProblem.problemId}
      initialAnswerState={loaded.answer}
      initialCheckpointObservation={loaded.observation}
      initialCheckpointInterpretation={loaded.interpretation}
      onExplanationOpened={() =>
        recordPracticeExplanationBeforeCheckpoint(
          sessionState.sessionId,
          activeProblem.problemId,
          learnerStorage,
        )
      }
      onCheckpointAssessed={(answer, observation) =>
        savePracticeSessionWhileActive(
          completionLatch,
          sessionState,
          answer,
          learnerStorage,
          observation,
        )
      }
      onFinish={handleFinish}
      onNextProblem={handleNextProblem}
      onPause={handlePause}
      onSkip={handleSkip}
      onStableChange={(answer, observation) =>
        savePracticeSessionWhileActive(
          completionLatch,
          sessionState,
          answer,
          learnerStorage,
          observation,
        )
      }
      problem={activeProblem}
      course={
        isFixedPracticeSession(sessionState)
          ? plannedCourse(sessionState.plan)
          : undefined
      }
      selfSelected={
        isFixedPracticeSession(sessionState) &&
        sessionState.plan?.version === SELECTED_PRACTICE_VERSION
      }
      review={sessionState.mode === "review"}
      checkpointFeedbackEnabled={checkpointFeedbackEnabled}
    />
  );
}

function PracticeProblemEpisode({
  position,
  course,
  selfSelected,
  review,
  checkpointFeedbackEnabled,
  sessionId,
  problem,
  hasNextProblem,
  focusHeadingOnMount,
  completionLatch,
  onFinish,
  onNextProblem,
  onSkip,
  onPause,
  onStableChange,
  onCheckpointAssessed,
  onExplanationOpened,
  initialAnswerState,
  initialCheckpointObservation,
  initialCheckpointInterpretation,
}: PracticeProblemEpisodeProps) {
  const [focusHint, strategyHint, nextStepHint] = problem.hints;
  const nextStepHintId = nextStepHint?.hintId;
  const [answerState, setAnswerState] = useState(() => initialAnswerState);
  const [revealedHints, setRevealedHints] = useState<
    readonly RevealedPracticeHint[]
  >([]);
  const [revealedSolution, setRevealedSolution] =
    useState<RevealedPracticeSolution | null>(null);
  const [pendingHintId, setPendingHintId] = useState<string | null>(null);
  const [isSolutionRevealPending, setIsSolutionRevealPending] = useState(false);
  const [isExplanationPending, setIsExplanationPending] = useState(false);
  const [explainedBeforeCheckpoint, setExplainedBeforeCheckpoint] = useState(
    () =>
      problem.reasoningCheckpoint !== undefined &&
      practiceExplanationClosesCheckpoint(sessionId, problem.problemId),
  );
  const [hintRevealFailed, setHintRevealFailed] = useState(false);
  const [solutionRevealFailed, setSolutionRevealFailed] = useState(false);
  const [storageError, setStorageError] = useState<
    "save" | "pause" | "finish" | "next" | "skip" | "checkpoint" | null
  >(null);
  const [finishOutcome, setFinishOutcome] =
    useState<Exclude<PracticeFinishOutcome, "completed">>("blocked");
  const [transitionPending, setTransitionPending] = useState(false);
  const [checkpointObservation, setCheckpointObservation] = useState(
    initialCheckpointObservation,
  );
  const [checkpointInterpretation, setCheckpointInterpretation] = useState(
    initialCheckpointInterpretation,
  );
  const [revealedCheckpoint, setRevealedCheckpoint] =
    useState<RevealedReasoningCheckpoint | null>(null);
  const [selectedOptionId, setSelectedOptionId] =
    useState<ReasoningCheckpointOptionId | null>(null);
  const [checkpointRevealPending, setCheckpointRevealPending] = useState(false);
  const [checkpointAssessmentPending, setCheckpointAssessmentPending] =
    useState(false);
  const [checkpointError, setCheckpointError] = useState(false);
  const [restorePending, setRestorePending] = useState(
    initialAnswerState.practice.hintExposures.length > 0 ||
      initialAnswerState.practice.solutionExposure !== null,
  );
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [restoreRetry, setRestoreRetry] = useState(0);
  const restorePendingRef = useRef(restorePending);
  const restoredHintIdsRef = useRef(
    new Set(
      initialAnswerState.practice.hintExposures.map(
        (exposure) => exposure.hintId,
      ),
    ),
  );
  const restoredSolutionRef = useRef(
    initialAnswerState.practice.solutionExposure !== null,
  );
  const answerStateRef = useRef(answerState);
  const checkpointObservationRef = useRef(checkpointObservation);
  const checkpointRevealGate = useRef(false);
  const checkpointAssessmentGate = useRef(false);
  const episodeActiveRef = useRef(true);
  const transitionGate = useRef(false);
  const stableWriteTail = useRef<Promise<void>>(Promise.resolve());
  const stableWriteSucceeded = useRef(true);
  const submissionGate = useRef(false);
  const hintRevealGate = useRef(false);
  const solutionRevealGate = useRef(false);
  const focusHintHeadingRef = useRef<HTMLHeadingElement>(null);
  const strategyHintHeadingRef = useRef<HTMLHeadingElement>(null);
  const nextStepHintHeadingRef = useRef<HTMLHeadingElement>(null);
  const solutionHeadingRef = useRef<HTMLHeadingElement>(null);
  const checkpointHeadingRef = useRef<HTMLHeadingElement>(null);
  const checkpointInterpretationHeadingRef = useRef<HTMLHeadingElement>(null);
  const problemHeadingRef = useRef<HTMLHeadingElement>(null);
  const isPending = answerState.status === "loading";
  const revealedFocusHint = revealedHints.find(
    (hint) => hint.hintId === focusHint.hintId,
  );
  const revealedStrategyHint = revealedHints.find(
    (hint) => hint.hintId === strategyHint.hintId,
  );
  const revealedNextStepHint = revealedHints.find(
    (hint) => hint.hintId === nextStepHintId,
  );
  const focusHintExposure = answerState.practice.hintExposures.find(
    (exposure) => exposure.hintId === focusHint.hintId,
  );
  const strategyHintExposure = answerState.practice.hintExposures.find(
    (exposure) => exposure.hintId === strategyHint.hintId,
  );
  const nextStepHintExposure = answerState.practice.hintExposures.find(
    (exposure) => exposure.hintId === nextStepHintId,
  );
  const canOpenFocusHint = isFocusHintAvailable(answerState, focusHint.hintId);
  const canOpenStrategyHint = isStrategyHintAvailable(
    answerState,
    focusHint.hintId,
    strategyHint.hintId,
  );
  const canOpenNextStepHint =
    nextStepHintId !== undefined &&
    isNextStepHintAvailable(answerState, strategyHint.hintId, nextStepHintId);
  const canOpenSolution = isSolutionAvailable(answerState, problem.hints);
  const canOpenExplanation =
    !revealedSolution &&
    !restorePending &&
    answerState.practice.submissions.some(
      ({ outcome }) => outcome === "correct",
    );
  const navigationComplete = isPracticeProblemNavigationComplete(answerState);
  const supportRevealPending =
    pendingHintId !== null || isSolutionRevealPending;
  const canOpenNextProblem =
    hasNextProblem &&
    navigationComplete &&
    !supportRevealPending &&
    !restorePending;
  const canFinishFromRail =
    !hasNextProblem &&
    navigationComplete &&
    !supportRevealPending &&
    !restorePending;
  const canSkipProblem = isPracticeProblemSkipAvailable(
    answerState,
    supportRevealPending || restorePending,
  );
  const canOpenCheckpoint =
    problem.reasoningCheckpoint !== undefined &&
    !explainedBeforeCheckpoint &&
    canAttemptReasoningCheckpoint(
      answerState.practice,
      checkpointObservation,
    ) &&
    !isPending &&
    !restorePending;

  useEffect(() => {
    if (!problem.reasoningCheckpoint) return;
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === PRACTICE_EXPLANATION_CHECKPOINT_KEY &&
        practiceExplanationClosesCheckpoint(sessionId, problem.problemId)
      )
        setExplainedBeforeCheckpoint(true);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [problem.problemId, problem.reasoningCheckpoint, sessionId]);

  useEffect(() => {
    episodeActiveRef.current = true;
    return () => {
      episodeActiveRef.current = false;
    };
  }, []);

  useEffect(() => {
    const exposures = initialAnswerState.practice.hintExposures;
    const solution = initialAnswerState.practice.solutionExposure;
    if (exposures.length === 0 && !solution) return;

    let active = true;
    restorePendingRef.current = true;
    void restorePracticePresentation(
      problem,
      initialAnswerState.practice,
      (problemId, hintId) =>
        course
          ? revealPracticeHint(problemId, hintId, sessionId)
          : revealPracticeHint(problemId, hintId),
      (problemId, solutionId) =>
        course
          ? revealPracticeSolution(problemId, solutionId, sessionId)
          : revealPracticeSolution(problemId, solutionId),
    )
      .then(({ hints, solution: revealed }) => {
        if (!active) return;
        setRevealedHints((current) =>
          mergeRestoredPracticeHints(current, hints),
        );
        setRevealedSolution((current) =>
          keepNewerPracticeSolution(current, revealed),
        );
      })
      .catch(() => {
        if (active) setRestoreFailed(true);
      })
      .finally(() => {
        if (active) {
          restorePendingRef.current = false;
          setRestorePending(false);
        }
      });
    return () => {
      active = false;
    };
  }, [initialAnswerState, problem, restoreRetry, course, sessionId]);

  useEffect(() => {
    if (focusHeadingOnMount && !restorePending && !restoreFailed) {
      problemHeadingRef.current?.focus();
    }
  }, [focusHeadingOnMount, restorePending, restoreFailed]);

  useEffect(() => {
    if (
      revealedFocusHint &&
      focusHintExposure &&
      !restoredHintIdsRef.current.has(focusHint.hintId)
    ) {
      focusHintHeadingRef.current?.focus();
    }
  }, [focusHint.hintId, focusHintExposure, revealedFocusHint]);

  useEffect(() => {
    if (
      revealedStrategyHint &&
      strategyHintExposure &&
      !restoredHintIdsRef.current.has(strategyHint.hintId)
    ) {
      strategyHintHeadingRef.current?.focus();
    }
  }, [revealedStrategyHint, strategyHint.hintId, strategyHintExposure]);

  useEffect(() => {
    if (
      nextStepHintId !== undefined &&
      revealedNextStepHint &&
      nextStepHintExposure &&
      !restoredHintIdsRef.current.has(nextStepHintId)
    ) {
      nextStepHintHeadingRef.current?.focus();
    }
  }, [revealedNextStepHint, nextStepHintId, nextStepHintExposure]);

  useEffect(() => {
    if (
      revealedSolution &&
      (!answerState.practice.solutionExposure || !restoredSolutionRef.current)
    ) {
      solutionHeadingRef.current?.focus();
    }
  }, [answerState.practice.solutionExposure, revealedSolution]);

  useEffect(() => {
    if (revealedCheckpoint) checkpointHeadingRef.current?.focus();
  }, [revealedCheckpoint]);

  useEffect(() => {
    if (checkpointObservation)
      checkpointInterpretationHeadingRef.current?.focus();
  }, [checkpointObservation]);

  function updateAnswerState(nextState: PracticeAnswerState) {
    if (
      completionLatch.current ||
      !episodeActiveRef.current ||
      transitionGate.current
    )
      return;
    answerStateRef.current = nextState;
    setAnswerState(nextState);
    const observation = checkpointObservationRef.current;
    stableWriteTail.current = stableWriteTail.current.then(async () => {
      if (!episodeActiveRef.current || completionLatch.current) return;
      try {
        stableWriteSucceeded.current = await onStableChange(
          nextState,
          observation,
        );
        if (!stableWriteSucceeded.current) setStorageError("save");
        else
          setStorageError((current) => (current === "save" ? null : current));
      } catch {
        stableWriteSucceeded.current = false;
        if (episodeActiveRef.current) setStorageError("save");
      }
    });
  }

  async function runPersistenceTransition(
    error: "pause" | "finish" | "next" | "skip",
    persist: () => Promise<boolean | PracticeFinishOutcome>,
  ) {
    if (transitionGate.current) return;
    transitionGate.current = true;
    setTransitionPending(true);
    try {
      await stableWriteTail.current;
      if (!episodeActiveRef.current || completionLatch.current) return;
      const outcome = await persist();
      if (outcome === true || outcome === "completed")
        episodeActiveRef.current = false;
      else {
        if (typeof outcome === "string") setFinishOutcome(outcome);
        setStorageError(error);
      }
    } catch {
      if (error === "finish") setFinishOutcome("outcome-unknown");
      if (episodeActiveRef.current) setStorageError(error);
    } finally {
      if (episodeActiveRef.current && !completionLatch.current) {
        transitionGate.current = false;
        setTransitionPending(false);
      }
    }
  }

  function handlePause() {
    if (
      completionLatch.current ||
      !episodeActiveRef.current ||
      transitionGate.current ||
      submissionGate.current ||
      answerStateRef.current.status === "loading" ||
      hintRevealGate.current ||
      solutionRevealGate.current ||
      checkpointAssessmentGate.current ||
      restorePendingRef.current
    )
      return;
    void runPersistenceTransition("pause", () =>
      onPause(answerStateRef.current, checkpointObservationRef.current),
    );
  }

  function handleAnswerChange(rawAnswer: string) {
    if (checkpointAssessmentGate.current || transitionGate.current) return;
    const current = answerStateRef.current;
    if (isMultipleChoiceSetAnswerState(current)) return;
    updateAnswerState(editShortNumericAnswer(current, rawAnswer));
  }

  function handleOptionToggle(optionId: string) {
    if (checkpointAssessmentGate.current || transitionGate.current) return;
    const current = answerStateRef.current;
    if (
      !isMultipleChoiceSetAnswerState(current) ||
      problem.response.kind !== "multiple-choice-set"
    )
      return;
    updateAnswerState(
      toggleMultipleChoiceSetOption(
        current,
        optionId,
        problem.response.options.map((option) => option.id),
      ),
    );
  }

  function handleAnswerSubmit() {
    if (
      completionLatch.current ||
      checkpointAssessmentGate.current ||
      transitionGate.current ||
      (selfSelected && solutionRevealGate.current)
    )
      return;
    const current = answerStateRef.current;
    const submit = (answer: string | readonly string[]) =>
      selfSelected
        ? submitPracticeAnswer(
            problem.problemId,
            answer,
            sessionId,
            current.practice.solutionExposure !== null,
          )
        : course
          ? submitPracticeAnswer(problem.problemId, answer, sessionId)
          : submitPracticeAnswer(problem.problemId, answer);
    const submitted = isMultipleChoiceSetAnswerState(current)
      ? runMultipleChoiceSetSubmission({
          state: current,
          gate: submissionGate,
          submit,
          onPending: updateAnswerState,
        })
      : runShortNumericAnswerSubmission({
          state: current,
          gate: submissionGate,
          submit,
          onPending: updateAnswerState,
        });
    void submitted.then((nextState) => {
      if (nextState) updateAnswerState(nextState);
    });
  }

  function handleFinish() {
    if (
      completionLatch.current ||
      !episodeActiveRef.current ||
      transitionGate.current ||
      restorePendingRef.current ||
      checkpointAssessmentGate.current
    )
      return;
    const nextSummary = requestPracticeFinish(
      answerStateRef.current,
      () => window.confirm(DIRTY_FINISH_MESSAGE),
      hintRevealGate.current || solutionRevealGate.current,
    );

    if (nextSummary) {
      void runPersistenceTransition("finish", () =>
        onFinish(
          nextSummary,
          answerStateRef.current,
          checkpointObservationRef.current,
        ),
      );
    }
  }

  function handleNextProblem() {
    if (
      completionLatch.current ||
      !episodeActiveRef.current ||
      transitionGate.current ||
      restorePendingRef.current ||
      checkpointAssessmentGate.current
    )
      return;
    const nextSummary = requestPracticeFinish(
      answerStateRef.current,
      () => window.confirm(DIRTY_NEXT_MESSAGE),
      hintRevealGate.current || solutionRevealGate.current,
    );

    if (
      nextSummary &&
      isPracticeProblemNavigationComplete(answerStateRef.current)
    ) {
      void runPersistenceTransition("next", () =>
        onNextProblem(
          nextSummary,
          answerStateRef.current,
          checkpointObservationRef.current,
        ),
      );
    }
  }

  function handleSkip() {
    if (
      completionLatch.current ||
      !episodeActiveRef.current ||
      transitionGate.current ||
      restorePendingRef.current ||
      checkpointAssessmentGate.current
    )
      return;
    const nextSummary = requestPracticeSkip(
      answerStateRef.current,
      () => window.confirm(DIRTY_SKIP_MESSAGE),
      hintRevealGate.current || solutionRevealGate.current,
    );

    if (nextSummary) {
      void runPersistenceTransition("skip", () => onSkip(nextSummary));
    }
  }

  function storeSuccessfulSolutionReveal(result: SuccessfulSolutionReveal) {
    setRevealedSolution(result.revealedSolution);
    updateAnswerState(result.answerState);
  }

  function storeSuccessfulHintReveal(result: SuccessfulHintReveal) {
    setRevealedHints((current) =>
      current.some((hint) => hint.hintId === result.revealedHint.hintId)
        ? current
        : [...current, result.revealedHint],
    );
    updateAnswerState(result.answerState);
  }

  async function runHintReveal(
    hintId: string,
    requestReveal: () => Promise<
      Awaited<ReturnType<typeof requestFocusHintReveal>>
    >,
  ) {
    if (completionLatch.current || transitionGate.current) return;
    await runPracticeHintReveal({
      gate: hintRevealGate,
      hintId,
      requestReveal,
      onStart: (pendingId) => {
        setHintRevealFailed(false);
        setPendingHintId(pendingId);
      },
      onSuccess: (result) => {
        setHintRevealFailed(false);
        storeSuccessfulHintReveal(result);
      },
      onError: () => setHintRevealFailed(true),
      onSettled: () => setPendingHintId(null),
    });
  }

  function handleFocusHintOpen() {
    void runHintReveal(focusHint.hintId, () =>
      requestFocusHintReveal(
        () => answerStateRef.current,
        focusHint,
        () =>
          course
            ? revealPracticeHint(problem.problemId, focusHint.hintId, sessionId)
            : revealPracticeHint(problem.problemId, focusHint.hintId),
      ),
    );
  }

  function handleStrategyHintOpen() {
    void runHintReveal(strategyHint.hintId, () =>
      requestStrategyHintReveal(
        () => answerStateRef.current,
        focusHint.hintId,
        strategyHint,
        () =>
          course
            ? revealPracticeHint(
                problem.problemId,
                strategyHint.hintId,
                sessionId,
              )
            : revealPracticeHint(problem.problemId, strategyHint.hintId),
      ),
    );
  }

  function handleNextStepHintOpen() {
    if (!nextStepHint) return;
    void runHintReveal(nextStepHint.hintId, () =>
      requestNextStepHintReveal(
        () => answerStateRef.current,
        strategyHint.hintId,
        nextStepHint,
        () =>
          course
            ? revealPracticeHint(
                problem.problemId,
                nextStepHint.hintId,
                sessionId,
              )
            : revealPracticeHint(problem.problemId, nextStepHint.hintId),
      ),
    );
  }

  function handleSolutionOpen() {
    if (completionLatch.current || transitionGate.current) return;
    void runPracticeSolutionReveal({
      gate: solutionRevealGate,
      requestReveal: () =>
        requestSolutionReveal(
          () => answerStateRef.current,
          problem.hints,
          problem.solution,
          () =>
            course
              ? revealPracticeSolution(
                  problem.problemId,
                  problem.solution.solutionId,
                  sessionId,
                )
              : revealPracticeSolution(
                  problem.problemId,
                  problem.solution.solutionId,
                ),
        ),
      onStart: () => {
        setSolutionRevealFailed(false);
        setIsSolutionRevealPending(true);
      },
      onSuccess: (result) => {
        setSolutionRevealFailed(false);
        storeSuccessfulSolutionReveal(result);
      },
      onError: () => setSolutionRevealFailed(true),
      onSettled: () => setIsSolutionRevealPending(false),
    });
  }

  async function handleExplanationOpen() {
    const accepted = answerStateRef.current.practice.submissions.find(
      ({ outcome }) => outcome === "correct",
    );
    if (
      !accepted ||
      isExplanationPending ||
      transitionGate.current ||
      checkpointAssessmentGate.current ||
      completionLatch.current
    )
      return;
    setSolutionRevealFailed(false);
    setIsExplanationPending(true);
    try {
      const explanation = await revealPracticeSolutionAfterSuccess(
        problem.problemId,
        problem.solution.solutionId,
        accepted.answer,
        course ? sessionId : undefined,
      );
      if (!episodeActiveRef.current || completionLatch.current) return;
      if (problem.reasoningCheckpoint) {
        await stableWriteTail.current;
        if (!(await onExplanationOpened()))
          throw new Error("Could not save explanation state.");
        if (!episodeActiveRef.current || completionLatch.current) return;
        setExplainedBeforeCheckpoint(true);
      }
      setRevealedSolution(explanation);
    } catch {
      if (episodeActiveRef.current) setSolutionRevealFailed(true);
    } finally {
      if (episodeActiveRef.current) setIsExplanationPending(false);
    }
  }

  async function handleCheckpointReveal() {
    const descriptor = problem.reasoningCheckpoint;
    if (
      !descriptor ||
      !isKnownReasoningCheckpointId(descriptor.checkpointId) ||
      isExplanationPending ||
      practiceExplanationClosesCheckpoint(sessionId, problem.problemId) ||
      !episodeActiveRef.current ||
      completionLatch.current ||
      transitionGate.current ||
      checkpointRevealGate.current ||
      checkpointAssessmentGate.current ||
      submissionGate.current ||
      hintRevealGate.current ||
      solutionRevealGate.current ||
      checkpointObservationRef.current ||
      answerStateRef.current.status === "loading" ||
      restorePendingRef.current ||
      !canAttemptReasoningCheckpoint(
        answerStateRef.current.practice,
        checkpointObservationRef.current,
      )
    )
      return;

    checkpointRevealGate.current = true;
    setCheckpointError(false);
    setCheckpointRevealPending(true);
    try {
      const revealed = await revealReasoningCheckpoint(
        problem.problemId,
        descriptor.checkpointId,
      );
      if (revealed.checkpointId !== descriptor.checkpointId)
        throw new Error("Revealed checkpoint does not match the request.");
      if (episodeActiveRef.current && !completionLatch.current)
        setRevealedCheckpoint(revealed);
    } catch {
      if (episodeActiveRef.current) setCheckpointError(true);
    } finally {
      checkpointRevealGate.current = false;
      if (episodeActiveRef.current) setCheckpointRevealPending(false);
    }
  }

  async function handleCheckpointSubmit() {
    const descriptor = problem.reasoningCheckpoint;
    if (
      !descriptor ||
      !isKnownReasoningCheckpointId(descriptor.checkpointId) ||
      isExplanationPending ||
      practiceExplanationClosesCheckpoint(sessionId, problem.problemId) ||
      !revealedCheckpoint ||
      !selectedOptionId ||
      !episodeActiveRef.current ||
      completionLatch.current ||
      transitionGate.current ||
      checkpointAssessmentGate.current ||
      submissionGate.current ||
      hintRevealGate.current ||
      solutionRevealGate.current ||
      restorePendingRef.current ||
      answerStateRef.current.status === "loading" ||
      checkpointObservationRef.current ||
      !canAttemptReasoningCheckpoint(
        answerStateRef.current.practice,
        checkpointObservationRef.current,
      )
    )
      return;

    const validSubmissionCountAtSubmit =
      answerStateRef.current.practice.submissions.length;
    checkpointAssessmentGate.current = true;
    setCheckpointError(false);
    setCheckpointAssessmentPending(true);
    try {
      const assessed = await submitReasoningCheckpointOption(
        problem.problemId,
        descriptor.checkpointId,
        selectedOptionId,
        getPracticeSummary(finishPractice(answerStateRef.current.practice)),
      );
      if (!episodeActiveRef.current || completionLatch.current) return;
      const observation: ReasoningCheckpointObservation = {
        checkpointId: descriptor.checkpointId,
        selectedOptionId,
        outcome: assessed.outcome,
        validSubmissionCountAtSubmit,
      };
      await stableWriteTail.current;
      if (!(await onCheckpointAssessed(answerStateRef.current, observation))) {
        setStorageError("checkpoint");
        return;
      }
      if (!episodeActiveRef.current || completionLatch.current) return;
      checkpointObservationRef.current = observation;
      setCheckpointObservation(observation);
      setCheckpointInterpretation(assessed.interpretation);
      setRevealedCheckpoint(null);
    } catch {
      if (episodeActiveRef.current) setCheckpointError(true);
    } finally {
      checkpointAssessmentGate.current = false;
      if (episodeActiveRef.current) setCheckpointAssessmentPending(false);
    }
  }

  const renderPractice = (knowledgeOffer: ReactNode) => (
    <TaskShell
      context={
        course
          ? `${PRACTICE_COURSES[course].label} · 5 класс`
          : position
            ? undefined
            : review
              ? "Повторная попытка"
              : "Тренировка"
      }
      learningSupport={
        <div className={styles["learning-support"]}>
          {revealedHints.length > 0 ? (
            <h2 className={styles["support-heading"]}>Помощь к этой задаче</h2>
          ) : null}
          {hintRevealFailed ? <PracticeHintRevealError /> : null}
          {restorePending ? (
            <p role="status">Восстанавливаем открытые подсказки и решение…</p>
          ) : null}
          {restoreFailed ? (
            <div>
              <p role="alert">
                Не удалось загрузить открытые подсказки или решение.
              </p>
              <button
                className={styles["hint-action"]}
                onClick={() => {
                  if (completionLatch.current) return;
                  restorePendingRef.current = true;
                  setRestorePending(true);
                  setRestoreFailed(false);
                  setRestoreRetry((value) => value + 1);
                }}
                type="button"
              >
                Повторить загрузку
              </button>
            </div>
          ) : null}

          {revealedFocusHint ? (
            <aside className={styles.hint}>
              <h2 ref={focusHintHeadingRef} tabIndex={-1}>
                Подсказка 1
              </h2>
              <p>{revealedFocusHint.text}</p>
            </aside>
          ) : null}

          {revealedStrategyHint ? (
            <aside className={styles.hint}>
              <h2 ref={strategyHintHeadingRef} tabIndex={-1}>
                Подсказка 2
              </h2>
              <p>{revealedStrategyHint.text}</p>
            </aside>
          ) : null}

          {revealedNextStepHint ? (
            <aside className={styles.hint}>
              <h2 ref={nextStepHintHeadingRef} tabIndex={-1}>
                Подсказка 3
              </h2>
              <p>{revealedNextStepHint.text}</p>
            </aside>
          ) : null}

          {solutionRevealFailed ? <PracticeSolutionRevealError /> : null}

          {revealedSolution ? (
            <section className={styles.solution}>
              <h2 ref={solutionHeadingRef} tabIndex={-1}>
                {answerState.practice.solutionExposure
                  ? "Решение открыто"
                  : "Разбор решения"}
              </h2>
              <p>{revealedSolution.text}</p>
              {revealedSolution.learning ? (
                <dl>
                  <dt>Тема</dt>
                  <dd>{revealedSolution.learning.topic}</dd>
                  <dt>Способ рассуждения</dt>
                  <dd>{revealedSolution.learning.method}</dd>
                  <dt>Что пригодилось</dt>
                  <dd>{revealedSolution.learning.prerequisites}</dd>
                </dl>
              ) : null}
            </section>
          ) : null}

          {knowledgeOffer}

          {canOpenCheckpoint && revealedCheckpoint ? (
            <section className={styles.checkpoint}>
              <h2 ref={checkpointHeadingRef} tabIndex={-1}>
                {revealedCheckpoint.heading}
              </h2>
              <fieldset disabled={checkpointAssessmentPending}>
                <legend>{revealedCheckpoint.question}</legend>
                {revealedCheckpoint.options.map((option) => (
                  <label key={option.id}>
                    <input
                      checked={selectedOptionId === option.id}
                      name={`checkpoint-${revealedCheckpoint.checkpointId}`}
                      onChange={() => setSelectedOptionId(option.id)}
                      type="radio"
                      value={option.id}
                    />
                    {option.text}
                  </label>
                ))}
              </fieldset>
              <button
                className={styles["hint-action"]}
                disabled={!selectedOptionId || checkpointAssessmentPending}
                onClick={() => void handleCheckpointSubmit()}
                type="button"
              >
                Проверить рассуждение
              </button>
            </section>
          ) : null}

          {checkpointError ? (
            <p aria-atomic="true" className={styles["hint-error"]} role="alert">
              Не удалось проверить рассуждение. Попробуй ещё раз.
            </p>
          ) : null}
          {checkpointRevealPending || checkpointAssessmentPending ? (
            <p role="status">Проверяем рассуждение…</p>
          ) : null}

          {checkpointInterpretation ? (
            <section className={styles.checkpoint}>
              <h2 ref={checkpointInterpretationHeadingRef} tabIndex={-1}>
                {checkpointInterpretation.learnerLabel}
              </h2>
              {checkpointInterpretation.progressGroup ? (
                <p>{checkpointInterpretation.progressGroup}</p>
              ) : null}
              <p>{checkpointInterpretation.conclusion}</p>
              {checkpointFeedbackEnabled &&
              !review &&
              checkpointObservation?.outcome === "incorrect" ? (
                <CheckpointFeedback
                  problemId={problem.problemId}
                  observation={checkpointObservation}
                  summary={getPracticeSummary(
                    finishPractice(answerState.practice),
                  )}
                />
              ) : null}
            </section>
          ) : null}
        </div>
      }
      answerRail={
        <div className={styles["answer-rail"]}>
          {problem.response.kind === "multiple-choice-set" &&
          isMultipleChoiceSetAnswerState(answerState) ? (
            <MultipleChoiceSetAnswer
              instruction={problem.response.instruction}
              locked={
                checkpointAssessmentPending ||
                transitionPending ||
                (selfSelected && isSolutionRevealPending)
              }
              onOptionToggle={handleOptionToggle}
              onSubmit={handleAnswerSubmit}
              options={problem.response.options}
              state={answerState}
            />
          ) : !isMultipleChoiceSetAnswerState(answerState) ? (
            <ShortNumericAnswer
              onAnswerChange={handleAnswerChange}
              onSubmit={handleAnswerSubmit}
              state={answerState}
              locked={
                checkpointAssessmentPending ||
                transitionPending ||
                (selfSelected && isSolutionRevealPending)
              }
            />
          ) : null}

          {storageError ? (
            <p aria-atomic="true" className={styles["hint-error"]} role="alert">
              {storageError === "pause"
                ? "Не удалось сохранить тренировку. Попробуй ещё раз."
                : storageError === "save"
                  ? "Не удалось сохранить тренировку. Попробуй ещё раз."
                  : storageError === "next"
                    ? "Не удалось перейти к следующей задаче. Попробуй ещё раз."
                    : storageError === "skip"
                      ? "Не удалось пропустить задачу. Попробуй ещё раз."
                      : storageError === "checkpoint"
                        ? "Рассуждение проверено, но сохранить его не удалось. Попробуй ещё раз сохранить тренировку."
                        : practiceFinishFeedback(finishOutcome)}
            </p>
          ) : null}

          {canOpenFocusHint ? (
            <button
              className={styles["hint-action"]}
              disabled={pendingHintId === focusHint.hintId}
              onClick={handleFocusHintOpen}
              type="button"
            >
              Подсказка
            </button>
          ) : null}

          {canOpenStrategyHint ? (
            <button
              className={styles["hint-action"]}
              disabled={pendingHintId === strategyHint.hintId}
              onClick={handleStrategyHintOpen}
              type="button"
            >
              Следующая подсказка
            </button>
          ) : null}

          {canOpenNextStepHint ? (
            <button
              className={styles["hint-action"]}
              disabled={pendingHintId === nextStepHintId}
              onClick={handleNextStepHintOpen}
              type="button"
            >
              Следующая подсказка
            </button>
          ) : null}

          {canOpenSolution ? (
            <button
              aria-busy={isSolutionRevealPending}
              className={styles["hint-action"]}
              disabled={isSolutionRevealPending}
              onClick={handleSolutionOpen}
              type="button"
            >
              Показать решение
            </button>
          ) : null}

          {canOpenExplanation && (
            <button
              aria-busy={isExplanationPending}
              className={styles["hint-action"]}
              disabled={isExplanationPending || checkpointAssessmentPending}
              onClick={() => void handleExplanationOpen()}
              type="button"
            >
              Разобрать решение
            </button>
          )}

          {canOpenCheckpoint && !revealedCheckpoint ? (
            <button
              className={styles["hint-action"]}
              disabled={checkpointRevealPending}
              onClick={() => void handleCheckpointReveal()}
              type="button"
            >
              Дополнительный вопрос
            </button>
          ) : null}

          {canSkipProblem ? (
            <button
              className={styles["hint-action"]}
              disabled={transitionPending}
              onClick={handleSkip}
              type="button"
            >
              Пропустить задачу
            </button>
          ) : null}

          {canOpenNextProblem ? (
            <button
              className={styles["next-action"]}
              disabled={checkpointAssessmentPending || transitionPending}
              onClick={handleNextProblem}
              type="button"
            >
              Следующая задача
            </button>
          ) : null}

          {canFinishFromRail ? (
            <PracticeFinishPrompt
              disabled={checkpointAssessmentPending || transitionPending}
              onFinish={handleFinish}
            />
          ) : null}
        </div>
      }
      backAction={
        <button
          disabled={
            isPending ||
            supportRevealPending ||
            restorePending ||
            checkpointAssessmentPending ||
            transitionPending
          }
          onClick={handlePause}
          type="button"
        >
          Сохранить и выйти
        </button>
      }
      finishAction={
        <button
          className={styles.finish}
          disabled={
            isPending ||
            supportRevealPending ||
            restorePending ||
            checkpointAssessmentPending ||
            transitionPending
          }
          onClick={handleFinish}
          type="button"
        >
          Завершить
        </button>
      }
      header={
        <header className={styles.header}>
          <p className={styles.eyebrow}>
            5 КЛАСС ·{" "}
            {PRACTICE_COURSES[course ?? "mathematics"].label.toUpperCase()}
            {selfSelected && " · Самостоятельный выбор"}
          </p>
          <h1 ref={problemHeadingRef} tabIndex={-1}>
            {problem.title}
          </h1>
          {position ? <p className={styles.position}>{position}</p> : null}
        </header>
      }
    >
      <TaskBlockText title={problem.reading ? "Задание" : "Условие задачи"}>
        <p className="problem-statement">{problem.statement}</p>
      </TaskBlockText>
      {problem.reading ? (
        <TaskBlockText title="Текст для чтения">
          <p>
            {problem.reading.author} · {problem.reading.format}
          </p>
          <p className="problem-statement">{problem.reading.text}</p>
          <details>
            <summary>Об источнике</summary>
            <p>
              <cite>{problem.reading.title}</cite>. {problem.reading.edition}
            </p>
            <a href={problem.reading.url} target="_blank" rel="noreferrer">
              Открыть источник
            </a>
          </details>
        </TaskBlockText>
      ) : null}
      {problem.media ? <ProblemMedia media={problem.media} /> : null}
    </TaskShell>
  );

  if (course) return renderPractice(null);

  return (
    <KnowledgeSupport
      renderSurface={(surface) => (
        <TaskShell
          backAction={null}
          finishAction={null}
          header={null}
          answerRail={null}
        >
          {surface}
        </TaskShell>
      )}
      sessionId={sessionId}
      problemId={problem.problemId}
      practice={answerState.practice}
      busy={
        isPending ||
        supportRevealPending ||
        restorePending ||
        restoreFailed ||
        transitionPending ||
        checkpointAssessmentPending ||
        checkpointRevealPending ||
        storageError !== null
      }
      beforeOpen={async () => {
        let pendingWrite;
        do {
          pendingWrite = stableWriteTail.current;
          await pendingWrite;
        } while (pendingWrite !== stableWriteTail.current);
        return (
          stableWriteSucceeded.current &&
          episodeActiveRef.current &&
          !completionLatch.current &&
          !transitionGate.current &&
          !submissionGate.current &&
          !hintRevealGate.current &&
          !solutionRevealGate.current &&
          !checkpointAssessmentGate.current &&
          !checkpointRevealGate.current &&
          !restorePendingRef.current
        );
      }}
      onReturn={() => problemHeadingRef.current?.focus()}
    >
      {renderPractice}
    </KnowledgeSupport>
  );
}

import {
  COURSE_PLAN_VERSIONS,
  isCoursePlanVersion,
  isCoursePracticeSubject,
  type CoursePracticePlan,
  type CoursePracticePlanVersion,
  type PracticeSubject,
} from "../domain/practice-course";
import { isSupervisedCourseSubject } from "../domain/supervised-course-route";
import { plannedCourse } from "./course-presentation";
import {
  isCanonicalStorage,
  refreshCanonicalStorage,
  assertCanonicalStorageCurrent,
  mutateCanonicalStorage,
  canonicalStorageRevision,
  CanonicalPersistenceError,
} from "../../learner/canonical-local-store";
import {
  captureLearnerStorage,
  currentLocalLearnerOwner,
  withLocalIdentityRead,
} from "../../learner/local-ownership";
import type { PracticeFinishOutcome } from "./practice-finish-outcome";
import { browserProblemMetadata } from "../application/browser-problem-metadata.generated";
import {
  isUnsupportedFuturePackSnapshot,
  isUnsupportedFuturePackSummary,
} from "./future-pack-snapshot";
import type {
  ActivePractice,
  PracticeHintExposure,
  PracticeSummary,
} from "../application/practice-state";
import {
  finishPractice,
  getPracticeSummary,
} from "../application/practice-state";
import {
  appendPracticeProgressEvidence,
  emptyPracticeProgressEvidence,
  getPracticeProgressContribution,
  validatePracticeProgressEvidence,
  type PracticeProgressContribution,
  type PracticeProgressEvidence,
} from "../application/practice-progress-evidence";
import {
  completedEpisodeFacts,
  validateCorePracticePlan,
  SELECTED_PRACTICE_VERSION,
  type SelectedPracticePlan,
  type CorePracticePlan,
  PRACTICE_PACKS,
  packProblemIds,
  packIdFromProblemIds,
  packIdFromCompletedProblemIds,
  validateCompletedEpisode,
  type CompletedPracticeEpisodeFacts,
  type CompletedPracticeEpisodeMode,
} from "../application/completed-practice-episode";
import {
  practiceCheckpointId,
  type ReasoningCheckpointInterpretation,
  type ReasoningCheckpointObservation,
  type ReasoningCheckpointVerification,
} from "../application/reasoning-checkpoint";
import {
  isMultipleChoiceSetAnswerState,
  type PracticeAnswerState,
} from "./practice-answer-state";
import { normalizeMultipleChoiceSetAnswer } from "../domain/multiple-choice-set-answer";
import { PROGRESS_EVIDENCE_STORAGE_KEY } from "./progress-evidence-storage";
import { isFixedPracticeSession } from "./fixed-practice-session-state";
import type {
  AdaptiveNoNextPracticeSessionState,
  ActivePracticeSessionState,
  FinishedPracticeSessionState,
  PracticeSessionResult,
} from "./fixed-practice-session-state";

export const PRACTICE_SESSION_STORAGE_KEY = "olympiad-trainer:practice-session";
export const PRACTICE_LATEST_COMPLETED_STORAGE_KEY =
  "olympiad-trainer:practice-latest-completed";
const PRACTICE_PROGRESS_FINISH_PENDING_KEY =
  "olympiad-trainer:practice-progress-finish-pending";
const PRACTICE_SERVER_FINISH_REQUEST_KEY =
  "olympiad-trainer:practice-server-finish-request";
const PRACTICE_SESSION_MUTATION_LOCK =
  "olympiad-trainer:practice-session-mutation";
export const PRACTICE_EXPLANATION_CHECKPOINT_KEY =
  "olympiad-trainer:practice-explanation-checkpoint";

function explanationProblemIds(sessionId: string) {
  if (typeof window === "undefined") return [];
  const raw = parsedRaw(
    window.localStorage.getItem(PRACTICE_EXPLANATION_CHECKPOINT_KEY),
  );
  return record(raw) &&
    raw.sessionId === sessionId &&
    Array.isArray(raw.problemIds)
    ? raw.problemIds
    : [];
}

export function practiceExplanationClosesCheckpoint(
  sessionId: string,
  problemId: string,
) {
  try {
    return explanationProblemIds(sessionId).includes(problemId);
  } catch {
    return false;
  }
}

export async function recordPracticeExplanationBeforeCheckpoint(
  sessionId: string,
  problemId: string,
  storage?: Storage,
) {
  if (!navigator.locks?.request) return false;
  const store = storage ?? captureLearnerStorage();
  return withLocalIdentityRead(() =>
    navigator.locks.request(
      PRACTICE_SESSION_MUTATION_LOCK,
      { mode: "exclusive" },
      async () => {
        await refreshCanonicalStorage(store, PRACTICE_SESSION_STORAGE_KEY);
        const draft = validatePracticeSessionSnapshot(
          parsedRaw(store.getItem(PRACTICE_SESSION_STORAGE_KEY)),
        );
        if (
          !draft ||
          "status" in draft ||
          draft.sessionId !== sessionId ||
          draft.problemIds[draft.activeProblemIndex] !== problemId
        )
          return false;
        const problemIds = [
          ...new Set([...explanationProblemIds(sessionId), problemId]),
        ];
        window.localStorage.setItem(
          PRACTICE_EXPLANATION_CHECKPOINT_KEY,
          JSON.stringify({ sessionId, problemIds }),
        );
        return explanationProblemIds(sessionId).includes(problemId);
      },
    ),
  );
}

function withPracticeSessionLock<T>(
  operation: (draft: Storage) => T,
  storage: Storage,
  options?: {
    admission?: { sessionId: string; fingerprint: string };
    refreshUnchangedDraft?: boolean;
  },
): Promise<T> {
  const admission = options?.admission;
  if (isCanonicalStorage(storage)) {
    return withLocalIdentityRead(() =>
      navigator.locks.request(
        PRACTICE_SESSION_MUTATION_LOCK,
        { mode: "exclusive" },
        async () => {
          // A newer revision can still contain the exact draft this tab read.
          // A changed draft must stay fenced even when the learner retries.
          if (options?.refreshUnchangedDraft)
            await refreshCanonicalStorage(
              storage,
              PRACTICE_SESSION_STORAGE_KEY,
            );
          return mutateCanonicalStorage(storage, (draft, record) => {
            if (
              draft.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null ||
              draft.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== null
            )
              throw new CanonicalPersistenceError("conflict");
            if (
              admission &&
              Object.hasOwn(record.operations, admission.sessionId)
            ) {
              if (
                record.sessionId !== admission.sessionId ||
                record.operations[admission.sessionId] !== admission.fingerprint
              )
                throw new CanonicalPersistenceError("conflict");
              return true as T;
            }
            const result = operation(draft);
            if (result === false)
              throw new CanonicalPersistenceError("conflict");
            const raw = draft.getItem(PRACTICE_SESSION_STORAGE_KEY);
            const sessionId =
              raw === null
                ? null
                : (JSON.parse(raw) as { sessionId: string }).sessionId;
            if (sessionId !== null && record.sessionId === null) {
              if (Object.hasOwn(record.operations, sessionId))
                throw new CanonicalPersistenceError("conflict");
              record.operations[sessionId] =
                admission?.fingerprint ?? "restored";
            }
            record.sessionId = sessionId;
            return result;
          });
        },
      ),
    );
  }
  if (typeof navigator === "undefined" || !navigator.locks?.request)
    return Promise.reject(new Error("Practice session lock is unavailable."));
  return withLocalIdentityRead(() =>
    navigator.locks.request(
      PRACTICE_SESSION_MUTATION_LOCK,
      { mode: "exclusive" },
      () => operation(storage),
    ),
  );
}

const problems = [
  browserProblemMetadata["coinciding-seats"],
  browserProblemMetadata["guaranteed-sock-pair"],
  browserProblemMetadata["table-impossible-sums"],
] as const;

const packProblemMetadata = browserProblemMetadata;
const transferProblem = browserProblemMetadata["brothers-ages-products"];
const parrotsProblem = browserProblemMetadata["parrots-guaranteed-colors"];
const pagesProblem = browserProblemMetadata["pages-without-digit-one"];

function storedPackProblems(problemIds: readonly string[]) {
  const packId = packIdFromProblemIds(problemIds);
  if (!packId) return null;
  return packProblemIds(packId).map((id) => packProblemMetadata[id]);
}

const transferProblems = [transferProblem, parrotsProblem] as const;
function storedTransferProblem(problemId: string) {
  return transferProblems.find((problem) => problem.id === problemId);
}
function storedAdaptiveProblem(problemId: string) {
  return (
    (problemId === problems[0].id ? problems[0] : undefined) ??
    storedTransferProblem(problemId) ??
    (problemId === pagesProblem.id ? pagesProblem : undefined)
  );
}

type StoredProblem =
  | (typeof problems)[number]
  | (typeof packProblemMetadata)[keyof typeof packProblemMetadata]
  | (typeof transferProblems)[number]
  | typeof pagesProblem;

type PracticeSessionSnapshotBase = Readonly<{
  sessionId: string;
  problemIds: readonly string[];
  activeProblemIndex: number;
  completedResults: readonly PracticeSessionResult[];
  activePractice: ActivePractice;
  reasoningCheckpointObservation?: ReasoningCheckpointObservation;
}>;

type CorePracticeSessionSnapshot = PracticeSessionSnapshotBase &
  Readonly<{
    mode?: "pack";
    plan?: CorePracticePlan;
    rawAnswer?: string;
    selectedOptionIds?: readonly string[];
  }>;

type AdaptivePracticeSessionSnapshot = Readonly<{
  sessionId: string;
  mode: "transfer" | "exploration" | "review";
  problemIds: readonly [
    | "brothers-ages-products"
    | "parrots-guaranteed-colors"
    | "pages-without-digit-one"
    | "coinciding-seats",
  ];
  activeProblemIndex: 0;
  completedResults: readonly [];
  activePractice: ActivePractice;
  rawAnswer: string;
  reasoningCheckpointObservation?: ReasoningCheckpointObservation;
}>;

export type PracticeSessionSnapshot =
  CorePracticeSessionSnapshot | AdaptivePracticeSessionSnapshot;

export type NoNextPracticeSessionSnapshot = FinishedPracticeSessionState;
export type UnfinishedPracticeSessionSnapshot =
  PracticeSessionSnapshot | NoNextPracticeSessionSnapshot;

type VerifyCheckpoint = (
  problemId: string,
  observation: ReasoningCheckpointObservation,
  summary: PracticeSummary,
) => Promise<ReasoningCheckpointVerification>;

type VerifiedCheckpointData<T> = Readonly<{
  value: T;
  interpretation: ReasoningCheckpointInterpretation | null;
  tableInterpretation?: ReasoningCheckpointInterpretation | null;
}>;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  return (
    Object.keys(value).every((key) => keys.includes(key)) &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function validCount(value: unknown, maximum: number): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= maximum
  );
}

function validSessionId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      value,
    )
  );
}

function validExposures(
  value: unknown,
  problem: StoredProblem,
  submissionCount: number,
): value is PracticeHintExposure[] {
  if (
    !Array.isArray(value) ||
    value.length > problem.hints.length ||
    !Array.from(value.keys()).every((index) => Object.hasOwn(value, index))
  )
    return false;

  return value.every(
    (exposure, index) =>
      record(exposure) &&
      exactKeys(exposure, ["hintId", "level", "validSubmissionCountAtOpen"]) &&
      exposure.hintId === problem.hints[index] &&
      exposure.level === ["focus", "strategy", "next-step"][index] &&
      validCount(exposure.validSubmissionCountAtOpen, submissionCount) &&
      (index === 0 ||
        exposure.validSubmissionCountAtOpen >=
          value[index - 1].validSubmissionCountAtOpen),
  );
}

function validSolution(
  value: unknown,
  problem: StoredProblem,
  submissionCount: number,
  hintExposures: readonly PracticeHintExposure[],
): boolean {
  if (value === null) return true;
  if (
    !record(value) ||
    !exactKeys(value, ["solutionId", "validSubmissionCountAtOpen"])
  )
    return false;

  const openedAt = value.validSubmissionCountAtOpen;
  return (
    value.solutionId === problem.solution &&
    hintExposures.length === problem.hints.length &&
    validCount(openedAt, submissionCount) &&
    openedAt > 0 &&
    hintExposures.every((hint) => hint.validSubmissionCountAtOpen <= openedAt)
  );
}

function validSummary(
  value: unknown,
  problem: StoredProblem,
): value is PracticeSummary {
  if (
    !record(value) ||
    !exactKeys(value, [
      "outcome",
      "validSubmissionCount",
      "hintExposures",
      "solutionExposure",
    ]) ||
    !validCount(value.validSubmissionCount, Number.MAX_SAFE_INTEGER) ||
    !validExposures(value.hintExposures, problem, value.validSubmissionCount) ||
    !validSolution(
      value.solutionExposure,
      problem,
      value.validSubmissionCount,
      value.hintExposures,
    )
  ) {
    return false;
  }

  if (value.validSubmissionCount === 0) {
    return value.outcome === "no-valid-submissions";
  }
  if (value.outcome === "incorrect-only") return true;
  if (value.outcome !== "eventually-correct") return false;

  // A correct submission must have happened after every recorded reveal.
  const summary = value as PracticeSummary;
  return (
    summary.hintExposures.every(
      (exposure) =>
        exposure.validSubmissionCountAtOpen < summary.validSubmissionCount,
    ) &&
    (summary.solutionExposure === null ||
      summary.solutionExposure.validSubmissionCountAtOpen <
        summary.validSubmissionCount)
  );
}

function validReasoningCheckpointObservation(
  value: unknown,
  problem: StoredProblem,
  submissionCount: number,
  firstCorrectSubmissionCount: number,
): value is ReasoningCheckpointObservation {
  return Boolean(
    record(value) &&
    typeof value.checkpointId === "string" &&
    value.checkpointId === practiceCheckpointId(problem.id) &&
    exactKeys(value, [
      "checkpointId",
      "selectedOptionId",
      "outcome",
      "validSubmissionCountAtSubmit",
    ]) &&
    (value.selectedOptionId === "A" ||
      value.selectedOptionId === "B" ||
      value.selectedOptionId === "C") &&
    (value.outcome === "correct" || value.outcome === "incorrect") &&
    validCount(value.validSubmissionCountAtSubmit, submissionCount) &&
    firstCorrectSubmissionCount > 0 &&
    value.validSubmissionCountAtSubmit >= firstCorrectSubmissionCount,
  );
}

function validResult(
  value: unknown,
  problem: StoredProblem,
  isFinal: boolean,
  allowFinalSkip = false,
): value is PracticeSessionResult {
  if (!record(value)) return false;
  const hasCheckpoint = Object.hasOwn(value, "reasoningCheckpointObservation");
  const keys = ["problemId", "problemTitle", "summary"];
  if (Object.hasOwn(value, "taskOutcome")) keys.push("taskOutcome");
  if (hasCheckpoint) {
    keys.push("reasoningCheckpointObservation", "firstCorrectSubmissionCount");
  }
  if (
    !exactKeys(value, keys) ||
    value.problemId !== problem.id ||
    value.problemTitle !== problem.title ||
    !validSummary(value.summary, problem)
  ) {
    return false;
  }

  const firstCorrectSubmissionCount = value.firstCorrectSubmissionCount;

  if (
    hasCheckpoint &&
    (value.taskOutcome !== undefined ||
      value.summary.outcome !== "eventually-correct" ||
      value.summary.solutionExposure !== null ||
      !validCount(
        firstCorrectSubmissionCount,
        value.summary.validSubmissionCount,
      ) ||
      value.summary.hintExposures.some(
        (exposure: PracticeHintExposure) =>
          exposure.validSubmissionCountAtOpen >= firstCorrectSubmissionCount,
      ) ||
      !validReasoningCheckpointObservation(
        value.reasoningCheckpointObservation,
        problem,
        value.summary.validSubmissionCount,
        firstCorrectSubmissionCount,
      ))
  ) {
    return false;
  }

  if (value.taskOutcome === "skipped") {
    return (
      (!isFinal || allowFinalSkip) &&
      value.summary.outcome !== "eventually-correct" &&
      value.summary.solutionExposure === null
    );
  }

  return (
    value.taskOutcome === undefined &&
    (isFinal ||
      value.summary.outcome === "eventually-correct" ||
      value.summary.solutionExposure !== null)
  );
}

export function validateLatestCompletedResults(
  value: unknown,
  mode?: "review",
  plan?: CorePracticePlan,
): readonly PracticeSessionResult[] | null {
  if (plan) {
    return Array.isArray(value) &&
      value.length > 0 &&
      value.length <= plan.problemIds.length &&
      Array.from(value.keys()).every((i) =>
        validResult(
          value[i],
          storedCoreProblem(plan.problemIds[i]),
          i === value.length - 1,
          i === value.length - 1,
        ),
      )
      ? value
      : null;
  }
  const completedPackId = Array.isArray(value)
    ? packIdFromCompletedProblemIds(
        value.map((result) =>
          record(result) && typeof result.problemId === "string"
            ? result.problemId
            : "",
        ),
      )
    : null;
  const completedPackProblems =
    completedPackId && Array.isArray(value)
      ? storedPackProblems(packProblemIds(completedPackId))!.slice(
          0,
          value.length,
        )
      : null;
  if (
    Array.isArray(value) &&
    completedPackProblems &&
    value.every((result, index) =>
      validResult(
        result,
        completedPackProblems[index],
        index === completedPackProblems.length - 1,
        index === completedPackProblems.length - 1,
      ),
    )
  )
    return value as readonly PracticeSessionResult[];
  if (
    Array.isArray(value) &&
    value.length === 1 &&
    storedAdaptiveProblem(value[0]?.problemId) &&
    (value[0]?.problemId !== problems[0].id || mode === "review") &&
    validResult(
      value[0],
      storedAdaptiveProblem(value[0].problemId)!,
      true,
      true,
    )
  )
    return value as readonly PracticeSessionResult[];
  if (
    !Array.isArray(value) ||
    (value.length !== 1 &&
      value.length !== 2 &&
      value.length !== problems.length) ||
    !value.every((result, index) =>
      validResult(
        result,
        problems[index],
        index === value.length - 1,
        value.length > 1 && index === value.length - 1,
      ),
    )
  ) {
    return null;
  }

  return value as readonly PracticeSessionResult[];
}

function validActivePractice(
  value: unknown,
  problem: StoredProblem,
): value is ActivePractice {
  if (
    !record(value) ||
    !exactKeys(value, [
      "status",
      "submissions",
      "hintExposures",
      "solutionExposure",
    ]) ||
    value.status !== "active" ||
    !Array.isArray(value.submissions) ||
    !value.submissions.every(
      (submission) =>
        record(submission) &&
        exactKeys(submission, ["answer", "outcome"]) &&
        typeof submission.answer === "string" &&
        validStoredSubmissionAnswer(submission.answer, problem) &&
        (submission.outcome === "correct" ||
          submission.outcome === "incorrect"),
    ) ||
    !validExposures(value.hintExposures, problem, value.submissions.length) ||
    !validSolution(
      value.solutionExposure,
      problem,
      value.submissions.length,
      value.hintExposures,
    )
  ) {
    return false;
  }

  const firstCorrect = value.submissions.findIndex(
    (submission) => submission.outcome === "correct",
  );
  if (
    firstCorrect >= 0 &&
    value.hintExposures.some(
      (exposure) => exposure.validSubmissionCountAtOpen >= firstCorrect + 1,
    )
  )
    return false;
  const solutionExposure =
    value.solutionExposure as ActivePractice["solutionExposure"];
  if (
    solutionExposure &&
    (solutionExposure.validSubmissionCountAtOpen === 0 ||
      (firstCorrect >= 0 &&
        solutionExposure.validSubmissionCountAtOpen > firstCorrect))
  )
    return false;
  return true;
}

function validStoredSubmissionAnswer(
  answer: string,
  problem: StoredProblem,
): boolean {
  if (!("optionIds" in problem)) return /^(?:0|[1-9][0-9]*)$/.test(answer);
  try {
    return (
      normalizeMultipleChoiceSetAnswer(
        JSON.parse(answer),
        problem.optionIds,
      ) === answer
    );
  } catch {
    return false;
  }
}

function validSelectedOptionIds(
  value: unknown,
  problem: StoredProblem,
): value is string[] {
  if (!Array.isArray(value)) return false;
  if (!("optionIds" in problem)) return false;
  const known: readonly string[] = problem.optionIds;
  return (
    value.length <= known.length &&
    value.every((id) => typeof id === "string" && known.includes(id)) &&
    new Set(value).size === value.length &&
    JSON.stringify(value) ===
      JSON.stringify(known.filter((id) => value.includes(id)))
  );
}

function storedCoreProblem(id: string): StoredProblem {
  return browserProblemMetadata[id as keyof typeof browserProblemMetadata];
}

function corePlanOf(
  state: { readonly plan?: CorePracticePlan } | { readonly mode: string },
) {
  return "plan" in state ? state.plan : undefined;
}

function validateSessionShape(
  value: unknown,
  length: number,
  mode?: "pack",
  plan?: CorePracticePlan,
): Record<string, unknown> | null {
  const packIds =
    record(value) && mode === "pack"
      ? value.status === "no-next" && Array.isArray(value.completedResults)
        ? value.completedResults.map((result) =>
            record(result) && typeof result.problemId === "string"
              ? result.problemId
              : "",
          )
        : Array.isArray(value.problemIds)
          ? value.problemIds.map((id) => (typeof id === "string" ? id : ""))
          : []
      : [];
  const selectedPackProblems =
    mode === "pack" ? storedPackProblems(packIds) : null;
  if (mode === "pack" && !selectedPackProblems) return null;
  const sessionProblems: readonly StoredProblem[] =
    selectedPackProblems ??
    (plan ? plan.problemIds.map(storedCoreProblem) : problems);
  if (record(value) && value.status === "no-next") {
    return exactKeys(value, [
      "sessionId",
      ...(mode === "pack" ? ["mode"] : []),
      ...(plan ? ["plan"] : []),
      "status",
      "completedResults",
    ]) &&
      (mode === "pack"
        ? value.mode === "pack"
        : !Object.hasOwn(value, "mode")) &&
      validSessionId(value.sessionId) &&
      Array.isArray(value.completedResults) &&
      value.completedResults.length === length &&
      Array.from(value.completedResults).every((result, index) =>
        validResult(
          result,
          sessionProblems[index],
          index === length - 1,
          index === length - 1,
        ),
      ) &&
      record(value.completedResults[length - 1]) &&
      value.completedResults[length - 1].taskOutcome === "skipped"
      ? value
      : null;
  }

  if (
    !record(value) ||
    !validSessionId(value.sessionId) ||
    !Array.isArray(value.problemIds) ||
    value.problemIds.length !== length ||
    !Array.from(value.problemIds).every(
      (id, index) => id === sessionProblems[index].id,
    ) ||
    (mode === "pack" ? value.mode !== "pack" : Object.hasOwn(value, "mode")) ||
    !validCount(value.activeProblemIndex, length - 1) ||
    !Array.isArray(value.completedResults) ||
    value.completedResults.length !== value.activeProblemIndex ||
    !Array.from(value.completedResults).every((result, index) =>
      validResult(result, sessionProblems[index], false),
    ) ||
    !validActivePractice(
      value.activePractice,
      sessionProblems[value.activeProblemIndex],
    )
  )
    return null;

  const problem = sessionProblems[value.activeProblemIndex];
  const answerKey = "optionIds" in problem ? "selectedOptionIds" : "rawAnswer";
  const keys = [
    "sessionId",
    ...(mode === "pack" ? ["mode"] : []),
    "problemIds",
    ...(plan ? ["plan"] : []),
    "activeProblemIndex",
    "completedResults",
    "activePractice",
    answerKey,
  ];
  if (Object.hasOwn(value, "reasoningCheckpointObservation"))
    keys.push("reasoningCheckpointObservation");
  if (
    !exactKeys(value, keys) ||
    (Object.hasOwn(value, "reasoningCheckpointObservation") &&
      (value.activePractice.solutionExposure !== null ||
        !validReasoningCheckpointObservation(
          value.reasoningCheckpointObservation,
          problem,
          value.activePractice.submissions.length,
          value.activePractice.submissions.findIndex(
            (submission: { outcome: string }) =>
              submission.outcome === "correct",
          ) + 1,
        ))) ||
    (answerKey === "rawAnswer"
      ? typeof value.rawAnswer !== "string"
      : !validSelectedOptionIds(value.selectedOptionIds, problem))
  ) {
    return null;
  }

  return value;
}

export function validatePracticeSessionSnapshot(
  value: unknown,
): UnfinishedPracticeSessionSnapshot | null {
  if (record(value) && value.mode === "pack")
    return validateSessionShape(value, 3, "pack") as
      CorePracticeSessionSnapshot | NoNextPracticeSessionSnapshot | null;
  if (
    record(value) &&
    (value.mode === "transfer" ||
      value.mode === "exploration" ||
      value.mode === "review")
  ) {
    if (!validSessionId(value.sessionId)) return null;
    if (value.status === "no-next")
      return exactKeys(value, [
        "sessionId",
        "mode",
        "status",
        "completedResults",
      ]) &&
        Array.isArray(value.completedResults) &&
        value.completedResults.length === 1 &&
        storedAdaptiveProblem(value.completedResults[0]?.problemId) &&
        (value.mode === "review") ===
          (value.completedResults[0].problemId === problems[0].id) &&
        (value.mode === "exploration") ===
          (value.completedResults[0].problemId === pagesProblem.id) &&
        validResult(
          value.completedResults[0],
          storedAdaptiveProblem(value.completedResults[0].problemId)!,
          true,
          true,
        ) &&
        value.completedResults[0].taskOutcome === "skipped"
        ? (value as AdaptiveNoNextPracticeSessionState)
        : null;
    const keys = [
      "sessionId",
      "mode",
      "problemIds",
      "activeProblemIndex",
      "completedResults",
      "activePractice",
      "rawAnswer",
    ];
    if (Object.hasOwn(value, "reasoningCheckpointObservation"))
      keys.push("reasoningCheckpointObservation");
    return exactKeys(value, keys) &&
      Array.isArray(value.problemIds) &&
      value.problemIds.length === 1 &&
      storedAdaptiveProblem(value.problemIds[0]) !== undefined &&
      (value.mode === "exploration") ===
        (value.problemIds[0] === pagesProblem.id) &&
      (value.mode === "review") === (value.problemIds[0] === problems[0].id) &&
      value.activeProblemIndex === 0 &&
      Array.isArray(value.completedResults) &&
      value.completedResults.length === 0 &&
      validActivePractice(
        value.activePractice,
        storedAdaptiveProblem(value.problemIds[0])!,
      ) &&
      typeof value.rawAnswer === "string" &&
      (!Object.hasOwn(value, "reasoningCheckpointObservation") ||
        (value.activePractice.solutionExposure === null &&
          validReasoningCheckpointObservation(
            value.reasoningCheckpointObservation,
            storedAdaptiveProblem(value.problemIds[0])!,
            value.activePractice.submissions.length,
            value.activePractice.submissions.findIndex(
              (submission: { outcome: string }) =>
                submission.outcome === "correct",
            ) + 1,
          )))
      ? (value as AdaptivePracticeSessionSnapshot)
      : null;
  }
  if (record(value) && Object.hasOwn(value, "plan")) {
    const plan = validateCorePracticePlan(value.plan);
    return plan
      ? (validateSessionShape(
          value,
          plan.problemIds.length,
          undefined,
          plan,
        ) as UnfinishedPracticeSessionSnapshot | null)
      : null;
  }
  return (validateSessionShape(value, 3) ??
    validateSessionShape(value, 2)) as UnfinishedPracticeSessionSnapshot | null;
}

export class UnsupportedPracticeStateError extends Error {
  constructor() {
    super(
      "This Practice state was saved by a newer version. Return to that version to continue.",
    );
    this.name = "UnsupportedPracticeStateError";
  }
}

function parsedRaw(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function knownProblem(id: unknown) {
  return typeof id === "string" && Object.hasOwn(browserProblemMetadata, id)
    ? browserProblemMetadata[id as keyof typeof browserProblemMetadata]
    : undefined;
}

function finishVersion(plan: CorePracticePlan | undefined) {
  return isCoursePlanVersion(plan?.version) ||
    plan?.version === SELECTED_PRACTICE_VERSION
    ? plan.version
    : 2;
}

function finishContributions(
  results: readonly PracticeSessionResult[],
  plan: CorePracticePlan | undefined,
) {
  return plan?.version === SELECTED_PRACTICE_VERSION
    ? []
    : results
        .map(getPracticeProgressContribution)
        .filter((entry) => entry !== null);
}

type CourseStartIntent = Readonly<{
  sessionId: string;
  status: "starting";
  admissions?: true;
  plan:
    | Pick<CoursePracticePlan, "grade" | "policy" | "version" | "subject">
    | SelectedPracticePlan;
}>;

function courseStartIntent(value: unknown): CourseStartIntent | null {
  if (
    !record(value) ||
    !(value.admissions === true
      ? exactKeys(value, ["status", "sessionId", "plan", "admissions"])
      : exactKeys(value, ["status", "sessionId", "plan"])) ||
    value.status !== "starting" ||
    !validSessionId(value.sessionId) ||
    !record(value.plan)
  )
    return null;
  if (value.plan.version === SELECTED_PRACTICE_VERSION) {
    return value.admissions === undefined &&
      validateCorePracticePlan(value.plan)?.version ===
        SELECTED_PRACTICE_VERSION
      ? (value as CourseStartIntent)
      : null;
  }
  if (
    !exactKeys(value.plan, ["version", "grade", "subject", "policy"]) ||
    !isCoursePracticeSubject(value.plan.subject) ||
    (value.admissions === true &&
      !isSupervisedCourseSubject(value.plan.subject)) ||
    value.plan.version !== COURSE_PLAN_VERSIONS[value.plan.subject] ||
    value.plan.grade !== 5 ||
    value.plan.policy !== 1
  )
    return null;
  return value as CourseStartIntent;
}

function inspectPracticeTransition(store: Storage): {
  pending: boolean;
  startingCourse: boolean;
  subject: PracticeSubject;
  selectedProblemId?: string;
} {
  const unfinished = parsedRaw(store.getItem(PRACTICE_SESSION_STORAGE_KEY));
  const pending =
    store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== null ||
    store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null;
  const intent = courseStartIntent(unfinished);
  return {
    pending,
    ...(intent?.plan.version === SELECTED_PRACTICE_VERSION
      ? { selectedProblemId: intent.plan.problemIds[0] }
      : {}),
    startingCourse: isCanonicalStorage(store) && !!intent,
    subject:
      record(unfinished) &&
      record(unfinished.plan) &&
      isCoursePracticeSubject(unfinished.plan.subject)
        ? unfinished.plan.subject
        : ("mathematics" as const),
  };
}

export type PracticeTransition = ReturnType<typeof inspectPracticeTransition>;

export async function claimCoursePracticeStart(
  subject: PracticeSubject,
  storage?: Storage,
  admissions?: true,
  selectedProblemId?: string,
) {
  if (
    admissions &&
    (selectedProblemId !== undefined || !isSupervisedCourseSubject(subject))
  )
    throw new Error("Invalid supervised Practice course.");
  const store = storage ?? captureLearnerStorage();
  if (!isCanonicalStorage(store))
    throw new Error(
      "Course Practice requires a supported browser storage connection.",
    );
  return withLocalIdentityRead(() =>
    navigator.locks.request(
      PRACTICE_SESSION_MUTATION_LOCK,
      { mode: "exclusive" },
      async () => {
        await refreshCanonicalStorage(store);
        assertNoUnsupportedPracticeStateInsideLock(store);
        if (
          store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== null ||
          store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null
        )
          throw new CanonicalPersistenceError("conflict");
        const raw = store.getItem(PRACTICE_SESSION_STORAGE_KEY);
        const existing = courseStartIntent(parsedRaw(raw));
        if (
          existing?.plan.subject === subject &&
          (existing.plan.version === SELECTED_PRACTICE_VERSION
            ? existing.plan.problemIds[0] === selectedProblemId
            : selectedProblemId === undefined)
        )
          return {
            sessionId: existing.sessionId,
            admissions: existing.admissions,
          };
        if (raw !== null) throw new CanonicalPersistenceError("conflict");
        const plan =
          selectedProblemId === undefined
            ? isCoursePracticeSubject(subject) &&
              ({
                version: COURSE_PLAN_VERSIONS[subject],
                grade: 5,
                subject,
                policy: 1,
              } as const)
            : validateCorePracticePlan({
                version: SELECTED_PRACTICE_VERSION,
                grade: 5,
                subject,
                problemIds: [selectedProblemId],
              });
        if (
          !plan ||
          !("subject" in plan) ||
          ("problemIds" in plan && plan.version !== SELECTED_PRACTICE_VERSION)
        )
          throw new Error("Invalid Practice start.");
        const intent: CourseStartIntent = {
          status: "starting",
          sessionId: crypto.randomUUID(),
          ...(admissions && { admissions }),
          plan,
        };
        await mutateCanonicalStorage(store, (draft, record) => {
          if (
            record.sessionId ||
            Object.hasOwn(record.operations, intent.sessionId)
          )
            throw new CanonicalPersistenceError("conflict");
          draft.setItem(PRACTICE_SESSION_STORAGE_KEY, JSON.stringify(intent));
          record.sessionId = intent.sessionId;
          record.operations[intent.sessionId] = "restored";
        });
        return { sessionId: intent.sessionId, admissions: intent.admissions };
      },
    ),
  );
}

export async function cancelLocalCourseStart(
  expectedId: string,
  storage: Storage | undefined,
  cancel: (
    sessionId: string,
    owner: ReturnType<typeof currentLocalLearnerOwner>,
    subject: PracticeSubject,
  ) => Promise<void>,
) {
  const store = storage ?? captureLearnerStorage();
  if (!isCanonicalStorage(store)) return false;
  return withLocalIdentityRead(() =>
    navigator.locks.request(
      PRACTICE_SESSION_MUTATION_LOCK,
      { mode: "exclusive" },
      async () => {
        await refreshCanonicalStorage(store);
        const raw = store.getItem(PRACTICE_SESSION_STORAGE_KEY);
        const intent = courseStartIntent(parsedRaw(raw));
        if (
          !intent ||
          intent.sessionId !== expectedId ||
          store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== null ||
          store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null
        )
          return false;
        const revision = canonicalStorageRevision(store);
        await cancel(
          intent.sessionId,
          currentLocalLearnerOwner(),
          intent.plan.subject,
        );
        await mutateCanonicalStorage(
          store,
          (draft, record) => {
            if (
              draft.getItem(PRACTICE_SESSION_STORAGE_KEY) !== raw ||
              record.sessionId !== intent.sessionId
            )
              throw new CanonicalPersistenceError("conflict");
            draft.removeItem(PRACTICE_SESSION_STORAGE_KEY);
            record.sessionId = null;
          },
          revision,
        );
        return true;
      },
    ),
  );
}

export async function promoteCoursePracticeStart(
  session: ActivePracticeSessionState,
  answer: PracticeAnswerState,
  storage?: Storage,
) {
  const store = storage ?? captureLearnerStorage();
  const course = plannedCourse(corePlanOf(session));
  if (!isCanonicalStorage(store) || !course) return false;
  const snapshot = activeSessionSnapshot(session, answer);
  if (!validatePracticeSessionSnapshot(snapshot)) return false;

  return withLocalIdentityRead(() =>
    navigator.locks.request(
      PRACTICE_SESSION_MUTATION_LOCK,
      { mode: "exclusive" },
      async () => {
        await refreshCanonicalStorage(store);
        const raw = store.getItem(PRACTICE_SESSION_STORAGE_KEY);
        const intent = courseStartIntent(parsedRaw(raw));
        if (
          intent?.plan.subject !== course ||
          intent.sessionId !== session.sessionId ||
          store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== null ||
          store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null
        )
          return false;
        await mutateCanonicalStorage(store, (draft, record) => {
          if (record.sessionId !== session.sessionId)
            throw new CanonicalPersistenceError("conflict");
          draft.setItem(PRACTICE_SESSION_STORAGE_KEY, JSON.stringify(snapshot));
        });
        return true;
      },
    ),
  );
}

function futureSnapshot(raw: string | null): boolean {
  const value = parsedRaw(raw);
  if (courseStartIntent(value)) return false;
  if (record(value) && Object.hasOwn(value, "plan"))
    return !validatePracticeSessionSnapshot(value);
  if (!isUnsupportedFuturePackSnapshot(value) || !record(value)) return false;
  const results = value.completedResults as Record<string, unknown>[];
  for (const [index, result] of results.entries()) {
    const known = knownProblem(result.problemId);
    if (known && !validResult(result, known, index === 2, index === 2))
      return false;
  }
  if (value.status !== "no-next") {
    const ids = value.problemIds as string[];
    const known = knownProblem(ids[value.activeProblemIndex as number]);
    if (known && !validActivePractice(value.activePractice, known))
      return false;
    if (
      known &&
      "optionIds" in known &&
      !validSelectedOptionIds(value.selectedOptionIds, known)
    )
      return false;
    if (known && Object.hasOwn(value, "reasoningCheckpointObservation")) {
      const practice = value.activePractice as ActivePractice;
      const firstCorrect =
        practice.submissions.findIndex(
          (submission) => submission.outcome === "correct",
        ) + 1;
      if (
        !validReasoningCheckpointObservation(
          value.reasoningCheckpointObservation,
          known,
          practice.submissions.length,
          firstCorrect,
        )
      )
        return false;
    }
  }
  return true;
}

function futureSummary(raw: string | null): boolean {
  const value = parsedRaw(raw);
  if (validateLatestCompletedSummary(value)) return false;
  if (record(value) && Object.hasOwn(value, "plan")) return true;
  if (!isUnsupportedFuturePackSummary(value)) return false;
  const results = Array.isArray(value)
    ? value
    : (value as { results: unknown[] }).results;
  return results.every((item, index) => {
    if (!record(item)) return false;
    const known = knownProblem(item.problemId);
    return (
      !known ||
      validResult(
        item,
        known,
        index === results.length - 1,
        index === results.length - 1,
      )
    );
  });
}

function hasUnsupportedPracticeState(store: Storage): boolean {
  if (
    futureSnapshot(store.getItem(PRACTICE_SESSION_STORAGE_KEY)) ||
    futureSummary(store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY))
  )
    return true;
  for (const key of [
    PRACTICE_PROGRESS_FINISH_PENDING_KEY,
    PRACTICE_SERVER_FINISH_REQUEST_KEY,
  ]) {
    const envelope = parsedRaw(store.getItem(key));
    if (
      record(envelope) &&
      typeof envelope.unfinishedBefore === "string" &&
      futureSnapshot(envelope.unfinishedBefore)
    )
      return true;
  }
  return false;
}

// Call under the shared Practice lock before any import or recovery mutation.
export function assertNoUnsupportedPracticeStateInsideLock(store: Storage) {
  if (hasUnsupportedPracticeState(store))
    throw new UnsupportedPracticeStateError();
}

function readPracticeSessionSnapshotWithRaw(store: Storage): Promise<{
  snapshot: UnfinishedPracticeSessionSnapshot;
  raw: string;
} | null> {
  if (isCanonicalStorage(store))
    return (async () => {
      await refreshCanonicalStorage(store);
      assertNoUnsupportedPracticeStateInsideLock(store);
      if (store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null)
        throw new CanonicalPersistenceError("conflict");
      const requestRaw = store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY);
      const request =
        requestRaw === null
          ? null
          : readServerPracticeFinishRequest(requestRaw);
      const raw = store.getItem(PRACTICE_SESSION_STORAGE_KEY);
      if (
        requestRaw !== null &&
        (!request ||
          raw !== request.unfinishedBefore ||
          store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY) !==
            request.completedBefore ||
          store.getItem(PROGRESS_EVIDENCE_STORAGE_KEY) !==
            request.progressBefore)
      )
        throw new CanonicalPersistenceError("conflict");
      if (raw === null) return null;
      const parsed: unknown = JSON.parse(raw);
      if (courseStartIntent(parsed) && requestRaw === null) return null;
      const snapshot = validatePracticeSessionSnapshot(parsed);
      if (snapshot) return { snapshot, raw };
      if (
        requestRaw !== null ||
        !record(parsed) ||
        Object.hasOwn(parsed, "sessionId") ||
        Object.hasOwn(parsed, "plan")
      )
        throw new CanonicalPersistenceError("conflict");

      // Handoff retains historical bytes. Admit a valid ID-less draft exactly
      // once, under the same lease and lock as ordinary session creation.
      const admitted = validatePracticeSessionSnapshot({
        sessionId: crypto.randomUUID(),
        ...parsed,
      });
      if (!admitted) throw new CanonicalPersistenceError("conflict");
      const admittedRaw = JSON.stringify(admitted);
      return withPracticeSessionLock((draft) => {
        if (draft.getItem(PRACTICE_SESSION_STORAGE_KEY) !== raw)
          throw new CanonicalPersistenceError("conflict");
        draft.setItem(PRACTICE_SESSION_STORAGE_KEY, admittedRaw);
        return { snapshot: admitted, raw: admittedRaw };
      }, store);
    })();
  return withPracticeSessionLock((store) => {
    assertNoUnsupportedPracticeStateInsideLock(store);
    let raw = store.getItem(PRACTICE_SESSION_STORAGE_KEY);
    const pendingRaw = store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY);
    if (pendingRaw !== null) {
      const pending = readPendingPracticeProgressFinish(pendingRaw);
      if (!pending) throw new Error("Practice Finish recovery is unresolved.");
      if (!pending.serverBacked) {
        if (raw !== null && raw !== pending.unfinishedBefore)
          throw new Error("Practice Finish recovery is unresolved.");
        if (raw === null) {
          const current = readPracticeFinishValues(store);
          if (
            !current ||
            (current.completed !== pending.completedBefore &&
              current.completed !== pending.completedAfter) ||
            (current.progress !== pending.progressBefore &&
              current.progress !== pending.progressAfter) ||
            !writeAndConfirm(
              store,
              PRACTICE_SESSION_STORAGE_KEY,
              pending.unfinishedBefore,
            )
          )
            throw new Error("Practice Finish recovery is unresolved.");
          raw = pending.unfinishedBefore;
        }
      } else if (raw === null) {
        if (
          reconcilePendingPracticeProgressFinish(
            store,
            pending.sessionId,
            pending.unfinishedBefore,
            pending.completedAfter,
          ) === "unresolved"
        )
          throw new Error("Practice Finish recovery is unresolved.");
        raw = store.getItem(PRACTICE_SESSION_STORAGE_KEY);
      }
    }
    if (raw === null) {
      const requestRaw = store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY);
      if (requestRaw !== null) {
        const request = readServerPracticeFinishRequest(requestRaw);
        if (
          !request ||
          store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY) !==
            request.completedAfter ||
          !restorePracticeFinishValues(
            store,
            {
              unfinished: request.unfinishedBefore,
              completed: request.completedBefore,
              progress: request.progressBefore,
            },
            {
              unfinished: null,
              completed: request.completedAfter,
              progress: request.progressBefore,
            },
          )
        )
          throw new Error("Practice Finish recovery is unresolved.");
        raw = request.unfinishedBefore;
      }
    }
    if (raw === null) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("Invalid saved Practice snapshot.");
    }
    const snapshot = validatePracticeSessionSnapshot(parsed);
    if (snapshot) return { snapshot, raw };

    const withSessionId =
      record(parsed) && !Object.hasOwn(parsed, "sessionId")
        ? { sessionId: crypto.randomUUID(), ...parsed }
        : parsed;
    const migrated = withSessionId;
    const validated = validatePracticeSessionSnapshot(migrated);
    if (validated) {
      const migratedRaw = JSON.stringify(migrated);
      store.setItem(PRACTICE_SESSION_STORAGE_KEY, migratedRaw);
      if (store.getItem(PRACTICE_SESSION_STORAGE_KEY) !== migratedRaw)
        throw new Error("Practice session migration was not persisted.");
      return { snapshot: validated, raw: migratedRaw };
    }

    throw new Error("Invalid saved Practice snapshot.");
  }, store);
}

export async function readPracticeSessionSnapshot(
  storage?: Storage,
): Promise<UnfinishedPracticeSessionSnapshot | null> {
  try {
    return (
      (
        await readPracticeSessionSnapshotWithRaw(
          storage ?? captureLearnerStorage(),
        )
      )?.snapshot ?? null
    );
  } catch (error) {
    if (
      error instanceof UnsupportedPracticeStateError ||
      error instanceof CanonicalPersistenceError
    )
      throw error;
    return null;
  }
}

async function verifyResultObservations(
  results: readonly PracticeSessionResult[],
  verifyCheckpoint: VerifyCheckpoint,
): Promise<readonly ReasoningCheckpointVerification[]> {
  const verifications: ReasoningCheckpointVerification[] = [];
  for (const result of results) {
    if (result.reasoningCheckpointObservation) {
      verifications.push(
        await verifyCheckpoint(
          result.problemId,
          result.reasoningCheckpointObservation,
          result.summary,
        ),
      );
    }
  }
  return verifications;
}

export async function readVerifiedPracticeSessionSnapshot(
  verifyCheckpoint: VerifyCheckpoint,
  storage?: Storage,
): Promise<
  VerifiedCheckpointData<UnfinishedPracticeSessionSnapshot | null> & {
    transition?: PracticeTransition;
  }
> {
  const store = storage ?? captureLearnerStorage();
  const saved = await readPracticeSessionSnapshotWithRaw(store);
  const transition = inspectPracticeTransition(store);
  const pending =
    transition.pending || transition.startingCourse ? { transition } : {};
  if (!saved) return { value: null, interpretation: null, ...pending };
  const { snapshot, raw } = saved;

  const resultVerification = await verifyResultObservations(
    snapshot.completedResults,
    verifyCheckpoint,
  );
  const activeVerification =
    "status" in snapshot || !snapshot.reasoningCheckpointObservation
      ? null
      : await verifyCheckpoint(
          ("mode" in snapshot && snapshot.mode !== "pack"
            ? storedAdaptiveProblem(snapshot.problemIds[0])!
            : snapshot.mode === "pack"
              ? storedPackProblems(snapshot.problemIds)![
                  snapshot.activeProblemIndex
                ]
              : storedCoreProblem(
                  snapshot.problemIds[snapshot.activeProblemIndex],
                )
          ).id,
          snapshot.reasoningCheckpointObservation,
          getPracticeSummary(finishPractice(snapshot.activePractice)),
        );
  await assertCanonicalStorageCurrent(store);
  if (store.getItem(PRACTICE_SESSION_STORAGE_KEY) !== raw)
    throw new Error("Practice snapshot changed during verification.");
  if (
    resultVerification.some((verification) => !verification.valid) ||
    activeVerification?.valid === false
  ) {
    throw new Error("Invalid saved Practice verification.");
  }
  return {
    value: snapshot,
    ...pending,
    interpretation: activeVerification?.valid
      ? activeVerification.interpretation
      : null,
  };
}

function activeSessionSnapshot(
  session: ActivePracticeSessionState,
  answer: PracticeAnswerState,
  reasoningCheckpointObservation?: ReasoningCheckpointObservation,
): PracticeSessionSnapshot {
  if (!isFixedPracticeSession(session))
    return {
      sessionId: session.sessionId,
      mode: session.mode,
      problemIds: [session.problemId],
      activeProblemIndex: 0,
      completedResults: [],
      activePractice: answer.practice,
      rawAnswer: "rawAnswer" in answer ? answer.rawAnswer : "",
      ...(reasoningCheckpointObservation
        ? { reasoningCheckpointObservation }
        : {}),
    };
  return {
    sessionId: session.sessionId,
    ...(session.mode === "pack" ? { mode: "pack" as const } : {}),
    problemIds:
      session.mode === "pack"
        ? (session.problemIds ?? packProblemIds(PRACTICE_PACKS[0].id))
        : (session.plan?.problemIds ??
          session.problemIds ?? [
            problems[0].id,
            problems[1].id,
            problems[2].id,
          ]),
    ...(session.plan ? { plan: session.plan } : {}),
    activeProblemIndex: session.activeProblemIndex,
    completedResults: session.completedResults,
    activePractice: answer.practice,
    ...(isMultipleChoiceSetAnswerState(answer)
      ? { selectedOptionIds: answer.selectedOptionIds }
      : { rawAnswer: answer.rawAnswer }),
    ...(reasoningCheckpointObservation
      ? { reasoningCheckpointObservation }
      : {}),
  };
}

function ownsPersistedPracticeSession(
  store: Storage,
  sessionId: string,
  plan?: CorePracticePlan,
): boolean {
  const raw = store.getItem(PRACTICE_SESSION_STORAGE_KEY);
  if (raw === null) return false;
  const persisted = validatePracticeSessionSnapshot(JSON.parse(raw));
  return (
    !!persisted &&
    persisted.sessionId === sessionId &&
    JSON.stringify(corePlanOf(persisted)) === JSON.stringify(plan)
  );
}

export async function createPracticeSessionSnapshot(
  session: ActivePracticeSessionState,
  answer: PracticeAnswerState,
  storage?: Storage,
): Promise<boolean> {
  if (session.activeProblemIndex !== 0 || session.completedResults.length !== 0)
    return false;
  const snapshot = activeSessionSnapshot(session, answer);
  if (!validatePracticeSessionSnapshot(snapshot)) return false;
  try {
    const store = storage ?? captureLearnerStorage();
    const fingerprint = isCanonicalStorage(store)
      ? Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(JSON.stringify(snapshot)),
            ),
          ),
          (byte) => byte.toString(16).padStart(2, "0"),
        ).join("")
      : "legacy";
    return await withPracticeSessionLock(
      (store) => {
        if (hasUnsupportedPracticeState(store)) return false;
        if (
          store.getItem(PRACTICE_SESSION_STORAGE_KEY) !== null ||
          store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== null ||
          store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null
        )
          return false;
        const raw = JSON.stringify(snapshot);
        store.setItem(PRACTICE_SESSION_STORAGE_KEY, raw);
        return store.getItem(PRACTICE_SESSION_STORAGE_KEY) === raw;
      },
      store,
      { admission: { sessionId: session.sessionId, fingerprint } },
    );
  } catch {
    return false;
  }
}

export async function savePracticeSessionSnapshot(
  session: ActivePracticeSessionState,
  answer: PracticeAnswerState,
  storage?: Storage,
  reasoningCheckpointObservation?: ReasoningCheckpointObservation,
): Promise<boolean> {
  const snapshot = activeSessionSnapshot(
    session,
    answer,
    reasoningCheckpointObservation,
  );
  if (
    !validSessionId(session.sessionId) ||
    (corePlanOf(session) && !validatePracticeSessionSnapshot(snapshot))
  )
    return false;
  try {
    const store = storage ?? captureLearnerStorage();
    return await withPracticeSessionLock(
      (store) => {
        if (hasUnsupportedPracticeState(store)) return false;
        if (
          store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== null ||
          store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null
        )
          return false;
        if (
          !ownsPersistedPracticeSession(
            store,
            session.sessionId,
            corePlanOf(session),
          )
        )
          return false;
        if (
          reasoningCheckpointObservation &&
          practiceExplanationClosesCheckpoint(
            session.sessionId,
            snapshot.problemIds[snapshot.activeProblemIndex],
          )
        ) {
          const current = validatePracticeSessionSnapshot(
            parsedRaw(store.getItem(PRACTICE_SESSION_STORAGE_KEY)),
          );
          if (
            !current ||
            "status" in current ||
            JSON.stringify(current.reasoningCheckpointObservation) !==
              JSON.stringify(reasoningCheckpointObservation)
          )
            return false;
        }
        const raw = JSON.stringify(snapshot);
        store.setItem(PRACTICE_SESSION_STORAGE_KEY, raw);
        return store.getItem(PRACTICE_SESSION_STORAGE_KEY) === raw;
      },
      store,
      { refreshUnchangedDraft: true },
    );
  } catch {
    return false;
  }
}

export async function saveNoNextPracticeSessionSnapshot(
  session: FinishedPracticeSessionState,
  storage?: Storage,
): Promise<boolean> {
  const validated = validatePracticeSessionSnapshot(session);
  if (!validated || !("status" in validated)) return false;
  try {
    const store = storage ?? captureLearnerStorage();
    return await withPracticeSessionLock((store) => {
      if (hasUnsupportedPracticeState(store)) return false;
      if (
        store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== null ||
        store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null
      )
        return false;
      if (
        !ownsPersistedPracticeSession(
          store,
          session.sessionId,
          corePlanOf(session),
        )
      )
        return false;
      const raw = JSON.stringify(session);
      store.setItem(PRACTICE_SESSION_STORAGE_KEY, raw);
      return store.getItem(PRACTICE_SESSION_STORAGE_KEY) === raw;
    }, store);
  } catch {
    return false;
  }
}

function clearPracticeSessionSnapshotInsideLock(storage: Storage): boolean {
  try {
    storage.removeItem(PRACTICE_SESSION_STORAGE_KEY);
    return storage.getItem(PRACTICE_SESSION_STORAGE_KEY) === null;
  } catch {
    return false;
  }
}

export async function clearPracticeSessionSnapshot(
  storage?: Storage,
): Promise<boolean> {
  try {
    const store = storage ?? captureLearnerStorage();
    return await withPracticeSessionLock(
      (store) =>
        !hasUnsupportedPracticeState(store) &&
        store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) === null &&
        store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) === null &&
        clearPracticeSessionSnapshotInsideLock(store),
      store,
    );
  } catch {
    return false;
  }
}

type LatestCompletedSummary = Readonly<{
  plan?: CorePracticePlan;
  mode?: "review";
  sessionId: string | null;
  results: readonly PracticeSessionResult[];
}>;

function validateLatestCompletedSummary(
  value: unknown,
): LatestCompletedSummary | null {
  if (Array.isArray(value)) {
    const results = validateLatestCompletedResults(value);
    return results ? { sessionId: null, results } : null;
  }
  if (
    !record(value) ||
    !exactKeys(value, [
      "sessionId",
      "results",
      ...(Object.hasOwn(value, "plan") ? ["plan"] : []),
      ...(Object.hasOwn(value, "mode") ? ["mode"] : []),
    ]) ||
    !validSessionId(value.sessionId)
  )
    return null;
  const plan = validateCorePracticePlan(value.plan);
  if (Object.hasOwn(value, "plan") && (!plan || Object.hasOwn(value, "mode")))
    return null;
  const results = validateLatestCompletedResults(
    value.results,
    value.mode === "review" ? "review" : undefined,
    plan ?? undefined,
  );
  if (
    Object.hasOwn(value, "mode") &&
    (value.mode !== "review" ||
      !results ||
      !validateCompletedEpisode("review", completedEpisodeFacts(results)))
  )
    return null;
  return results
    ? {
        sessionId: value.sessionId,
        results,
        ...(plan ? { plan } : {}),
        ...(value.mode === "review" ? { mode: "review" as const } : {}),
      }
    : null;
}

function serializeLatestCompletedSummary(
  results: readonly PracticeSessionResult[],
  sessionId: string,
  mode?: "review",
  plan?: CorePracticePlan,
) {
  return JSON.stringify({
    sessionId,
    results,
    ...(mode ? { mode } : {}),
    ...(plan ? { plan } : {}),
  });
}

export function readLatestCompletedResults(
  storage?: Storage,
): readonly PracticeSessionResult[] | null {
  try {
    const store = storage ?? captureLearnerStorage();
    const raw = store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY);
    if (raw === null) return null;
    return validateLatestCompletedSummary(JSON.parse(raw))?.results ?? null;
  } catch {
    return null;
  }
}

export async function readVerifiedLatestCompletedResults(
  verifyCheckpoint: VerifyCheckpoint,
  storage?: Storage,
): Promise<
  VerifiedCheckpointData<readonly PracticeSessionResult[] | null> & {
    sessionId?: string | null;
    mode?: "review";
    plan?: CorePracticePlan;
  }
> {
  const store = storage ?? captureLearnerStorage();
  const raw = store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY);
  let summary: LatestCompletedSummary | null = null;
  try {
    summary =
      raw === null ? null : validateLatestCompletedSummary(JSON.parse(raw));
  } catch {
    return { value: null, interpretation: null };
  }
  const results = summary?.results;
  if (!results) return { value: null, interpretation: null };

  const verification = await verifyResultObservations(
    results,
    verifyCheckpoint,
  );
  if (store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY) !== raw)
    throw new Error("Completed Practice results changed during verification.");
  if (verification.some((item) => !item.valid)) {
    return { value: null, interpretation: null };
  }
  const interpretations = verification.flatMap((item) =>
    item.valid ? [item.interpretation] : [],
  );
  return {
    value: results,
    sessionId: summary?.sessionId ?? null,
    ...(summary?.mode ? { mode: summary.mode } : {}),
    ...(summary?.plan ? { plan: summary.plan } : {}),
    interpretation:
      interpretations.find(
        (item) => item.learnerLabel === "Как гарантировать результат",
      ) ?? null,
    tableInterpretation:
      interpretations.find(
        (item) =>
          item.capability ===
          "Доказывать глобальную невозможность через ограничения",
      ) ?? null,
  };
}

export function saveLatestCompletedResults(
  results: readonly PracticeSessionResult[],
  storage?: Storage,
  sessionId?: string,
  mode?: "review",
  plan?: CorePracticePlan,
): boolean {
  if (
    (plan && (!sessionId || mode || !validateCorePracticePlan(plan))) ||
    !validateLatestCompletedResults(results, mode, plan) ||
    (sessionId !== undefined && !validSessionId(sessionId))
  )
    return false;
  try {
    const store = storage ?? captureLearnerStorage();
    if (hasUnsupportedPracticeState(store)) return false;
    store.setItem(
      PRACTICE_LATEST_COMPLETED_STORAGE_KEY,
      sessionId === undefined
        ? JSON.stringify(results)
        : serializeLatestCompletedSummary(results, sessionId, mode, plan),
    );
    return true;
  } catch {
    return false;
  }
}

type PracticeFinishValues = Readonly<{
  unfinished: string | null;
  completed: string | null;
  progress: string | null;
}>;

type PendingPracticeProgressFinish = Readonly<{
  sessionId: string;
  unfinishedBefore: string;
  completedBefore: string | null;
  progressBefore: string | null;
  completedAfter: string;
  progressAfter: string | null;
  serverBacked?: true;
}>;

export type ServerPracticeFinishPayload = Readonly<{
  version?: 2 | CoursePracticePlanVersion | typeof SELECTED_PRACTICE_VERSION;
  sessionId: string;
  contributions: readonly PracticeProgressContribution[];
  episodeMode?: CompletedPracticeEpisodeMode;
  episodeFacts?: CompletedPracticeEpisodeFacts;
  adaptiveFacts?: Readonly<{
    problemId:
      | "brothers-ages-products"
      | "parrots-guaranteed-colors"
      | "pages-without-digit-one";
    attempted: boolean;
    solutionExposed: boolean;
  }>;
}>;

type ServerPracticeFinishRequest = ServerPracticeFinishPayload &
  Readonly<{
    unfinishedBefore: string;
    completedBefore: string | null;
    progressBefore: string | null;
    completedAfter: string;
  }>;

function readServerPracticeFinishRequest(
  raw: string,
): ServerPracticeFinishRequest | null {
  try {
    const value: unknown = JSON.parse(raw);
    const requestKeys = [
      "sessionId",
      "contributions",
      "unfinishedBefore",
      "completedBefore",
      "progressBefore",
      "completedAfter",
    ];
    if (record(value) && Object.hasOwn(value, "version"))
      requestKeys.push("version");
    if (record(value) && Object.hasOwn(value, "adaptiveFacts"))
      requestKeys.push("adaptiveFacts");
    if (record(value) && Object.hasOwn(value, "episodeMode"))
      requestKeys.push("episodeMode", "episodeFacts");
    if (
      !record(value) ||
      !exactKeys(value, requestKeys) ||
      (Object.hasOwn(value, "version") &&
        ((value.version !== 2 &&
          value.version !== SELECTED_PRACTICE_VERSION &&
          !isCoursePlanVersion(value.version)) ||
          Object.hasOwn(value, "adaptiveFacts") ||
          !Object.hasOwn(value, "episodeMode"))) ||
      !validSessionId(value.sessionId) ||
      typeof value.unfinishedBefore !== "string" ||
      !(
        value.completedBefore === null ||
        typeof value.completedBefore === "string"
      ) ||
      !(
        value.progressBefore === null ||
        typeof value.progressBefore === "string"
      ) ||
      typeof value.completedAfter !== "string" ||
      !Array.isArray(value.contributions)
    )
      return null;
    const unfinished = validatePracticeSessionSnapshot(
      JSON.parse(value.unfinishedBefore),
    );
    const summary = validateLatestCompletedSummary(
      JSON.parse(value.completedAfter),
    );
    const results = summary?.results;
    if (summary?.sessionId && summary.sessionId !== value.sessionId)
      return null;
    if (
      !unfinished ||
      unfinished.sessionId !== value.sessionId ||
      !results ||
      JSON.stringify(corePlanOf(unfinished)) !== JSON.stringify(summary?.plan)
    )
      return null;
    const expected =
      "status" in unfinished
        ? expectedUnfinishedForFinish(unfinished, null, results)
        : expectedUnfinishedForFinish(
            {
              sessionId: unfinished.sessionId,
              ...(!unfinished.mode || unfinished.mode === "pack"
                ? {
                    problemIds: unfinished.problemIds,
                    ...(corePlanOf(unfinished)
                      ? { plan: corePlanOf(unfinished) }
                      : {}),
                  }
                : {}),
              ...("mode" in unfinished && unfinished.mode !== "pack"
                ? {
                    mode: unfinished.mode,
                    problemId: unfinished.problemIds[0],
                  }
                : unfinished.mode === "pack"
                  ? { mode: "pack" as const }
                  : {}),
              activeProblemIndex: unfinished.activeProblemIndex,
              completedResults: unfinished.completedResults,
            } as ActivePracticeSessionState,
            restoreAnswerState(unfinished),
            results,
          );
    const contributions = finishContributions(results, corePlanOf(unfinished));
    const adaptiveFacts = adaptiveFinishFacts(unfinished, results);
    const mode = "mode" in unfinished ? unfinished.mode : "core";
    const expectedEpisode = completedEpisodeFacts(
      results,
      corePlanOf(unfinished),
    );
    if (
      expectedEpisode.version === 2 &&
      value.version !== finishVersion(expectedEpisode.plan)
    )
      return null;
    if (
      isCoursePlanVersion(value.version) &&
      corePlanOf(unfinished)?.version !== value.version
    )
      return null;
    const legacyBrothersFacts =
      adaptiveFacts?.problemId === "brothers-ages-products"
        ? {
            attempted: adaptiveFacts.attempted,
            solutionExposed: adaptiveFacts.solutionExposed,
          }
        : null;
    if (
      expected !== value.unfinishedBefore ||
      contributions.length > (corePlanOf(unfinished)?.version === 2 ? 5 : 2) ||
      JSON.stringify(value.contributions) !== JSON.stringify(contributions) ||
      (!Object.hasOwn(value, "version") &&
        JSON.stringify(value.adaptiveFacts) !== JSON.stringify(adaptiveFacts) &&
        JSON.stringify(value.adaptiveFacts) !==
          JSON.stringify(legacyBrothersFacts)) ||
      (Object.hasOwn(value, "episodeMode") &&
        (value.episodeMode !== mode ||
          !validateCompletedEpisode(value.episodeMode, value.episodeFacts) ||
          JSON.stringify(value.episodeFacts) !==
            JSON.stringify(expectedEpisode)))
    )
      return null;
    return value as ServerPracticeFinishRequest;
  } catch {
    return null;
  }
}

function adaptiveFinishFacts(
  session:
    | ActivePracticeSessionState
    | FinishedPracticeSessionState
    | UnfinishedPracticeSessionSnapshot,
  results: readonly PracticeSessionResult[],
): ServerPracticeFinishPayload["adaptiveFacts"] {
  if (session.mode !== "transfer" && session.mode !== "exploration")
    return undefined;
  const result = results.length === 1 ? results[0] : null;
  if (
    !result ||
    !storedAdaptiveProblem(result.problemId) ||
    (!("status" in session) &&
      result.problemId !==
        ("problemIds" in session ? session.problemIds[0] : session.problemId))
  )
    return undefined;
  return {
    problemId: result.problemId as
      | "brothers-ages-products"
      | "parrots-guaranteed-colors"
      | "pages-without-digit-one",
    attempted:
      result.problemId === "pages-without-digit-one" ||
      result.summary.validSubmissionCount > 0,
    solutionExposed: result.summary.solutionExposure !== null,
  };
}

function expectedUnfinishedForFinish(
  session: ActivePracticeSessionState | FinishedPracticeSessionState,
  answer: PracticeAnswerState | null,
  results: readonly PracticeSessionResult[],
): string | null {
  if ("status" in session) {
    return JSON.stringify(results) === JSON.stringify(session.completedResults)
      ? JSON.stringify(session)
      : null;
  }
  const currentResult = results.at(-1);
  if (
    !answer ||
    !currentResult ||
    results.length !== session.completedResults.length + 1 ||
    JSON.stringify(results.slice(0, -1)) !==
      JSON.stringify(session.completedResults) ||
    JSON.stringify(currentResult.summary) !==
      JSON.stringify(getPracticeSummary(finishPractice(answer.practice)))
  )
    return null;
  return JSON.stringify(
    activeSessionSnapshot(
      session,
      answer,
      currentResult.reasoningCheckpointObservation,
    ),
  );
}

export async function isCurrentPracticeFinish(
  session: ActivePracticeSessionState | FinishedPracticeSessionState,
  answer: PracticeAnswerState | null,
  results: readonly PracticeSessionResult[],
  storage?: Storage,
): Promise<boolean> {
  const expected = expectedUnfinishedForFinish(session, answer, results);
  try {
    const store = storage ?? captureLearnerStorage();
    if (isCanonicalStorage(store)) {
      await assertCanonicalStorageCurrent(store);
      if (
        hasUnsupportedPracticeState(store) ||
        store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null
      )
        return false;
      const raw = store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY);
      if (raw !== null) {
        const request = readServerPracticeFinishRequest(raw);
        return (
          !!request &&
          request.sessionId === session.sessionId &&
          request.unfinishedBefore === expected &&
          store.getItem(PRACTICE_SESSION_STORAGE_KEY) === expected &&
          store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY) ===
            request.completedBefore &&
          store.getItem(PROGRESS_EVIDENCE_STORAGE_KEY) ===
            request.progressBefore
        );
      }
      return (
        !!expected &&
        store.getItem(PRACTICE_SESSION_STORAGE_KEY) === expected &&
        !!validateLatestCompletedResults(
          results,
          session.mode === "review" ? "review" : undefined,
          corePlanOf(session),
        )
      );
    }
    return await withPracticeSessionLock((store) => {
      if (hasUnsupportedPracticeState(store)) return false;
      const currentUnfinished = store.getItem(PRACTICE_SESSION_STORAGE_KEY);
      const requestRaw = store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY);
      if (requestRaw !== null) {
        const request = readServerPracticeFinishRequest(requestRaw);
        if (!request || request.sessionId !== session.sessionId) return false;
        if (currentUnfinished === null)
          return (
            store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY) ===
            request.completedAfter
          );
        const current = validatePracticeSessionSnapshot(
          JSON.parse(currentUnfinished),
        );
        return current?.sessionId === session.sessionId;
      }
      if (
        !expected ||
        !validateLatestCompletedResults(
          results,
          session.mode === "review" ? "review" : undefined,
          corePlanOf(session),
        )
      )
        return false;
      const pendingRaw = store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY);
      if (pendingRaw === null) return currentUnfinished === expected;
      const pending = readPendingPracticeProgressFinish(pendingRaw);
      return (
        pending !== null &&
        pending.sessionId === session.sessionId &&
        pending.unfinishedBefore === expected &&
        pending.completedAfter === JSON.stringify(results) &&
        (currentUnfinished === expected || currentUnfinished === null)
      );
    }, store);
  } catch {
    return false;
  }
}

function readPracticeFinishValues(store: Storage): PracticeFinishValues | null {
  try {
    return {
      unfinished: store.getItem(PRACTICE_SESSION_STORAGE_KEY),
      completed: store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY),
      progress: store.getItem(PROGRESS_EVIDENCE_STORAGE_KEY),
    };
  } catch {
    return null;
  }
}

function writeAndConfirm(
  store: Storage,
  key: string,
  intended: string | null,
): boolean {
  try {
    if (intended === null) store.removeItem(key);
    else store.setItem(key, intended);
  } catch {
    // A storage implementation can mutate and then report failure.
  }
  try {
    return store.getItem(key) === intended;
  } catch {
    return false;
  }
}

function progressBeforeOrEmpty(raw: string | null) {
  if (raw === null) return emptyPracticeProgressEvidence();
  try {
    return (
      validatePracticeProgressEvidence(JSON.parse(raw)) ??
      emptyPracticeProgressEvidence()
    );
  } catch {
    return emptyPracticeProgressEvidence();
  }
}

function progressAfterResults(
  before: PracticeProgressEvidence,
  results: readonly PracticeSessionResult[],
): PracticeProgressEvidence | null {
  let current: PracticeProgressEvidence = before;
  for (const result of results) {
    const contribution = getPracticeProgressContribution(result);
    if (!contribution) continue;
    const next = appendPracticeProgressEvidence(current, contribution);
    if (!next) return null;
    current = next;
  }
  return current;
}

function hasProgressContribution(results: readonly PracticeSessionResult[]) {
  return results.some(
    (result) => getPracticeProgressContribution(result) !== null,
  );
}

function restorePracticeFinishValues(
  store: Storage,
  before: PracticeFinishValues,
  after: PracticeFinishValues,
): boolean {
  const current = readPracticeFinishValues(store);
  if (
    !current ||
    (current.unfinished !== before.unfinished &&
      current.unfinished !== after.unfinished) ||
    (current.completed !== before.completed &&
      current.completed !== after.completed) ||
    (current.progress !== before.progress &&
      current.progress !== after.progress)
  )
    return false;

  for (const [key, actual, previous] of [
    [PROGRESS_EVIDENCE_STORAGE_KEY, current.progress, before.progress],
    [
      PRACTICE_LATEST_COMPLETED_STORAGE_KEY,
      current.completed,
      before.completed,
    ],
    [PRACTICE_SESSION_STORAGE_KEY, current.unfinished, before.unfinished],
  ] as const) {
    if (actual !== previous && !writeAndConfirm(store, key, previous))
      return false;
  }
  const restored = readPracticeFinishValues(store);
  return (
    restored !== null &&
    restored.unfinished === before.unfinished &&
    restored.completed === before.completed &&
    restored.progress === before.progress
  );
}

function readPendingPracticeProgressFinish(
  raw: string,
): PendingPracticeProgressFinish | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !record(value) ||
      !exactKeys(value, [
        "sessionId",
        "unfinishedBefore",
        "completedBefore",
        "progressBefore",
        "completedAfter",
        "progressAfter",
        ...(value.serverBacked === true ? ["serverBacked"] : []),
      ]) ||
      !validSessionId(value.sessionId) ||
      typeof value.unfinishedBefore !== "string" ||
      !(
        value.completedBefore === null ||
        typeof value.completedBefore === "string"
      ) ||
      !(
        value.progressBefore === null ||
        typeof value.progressBefore === "string"
      ) ||
      typeof value.completedAfter !== "string" ||
      !(value.progressAfter === null || typeof value.progressAfter === "string")
    )
      return null;
    const unfinished = validatePracticeSessionSnapshot(
      JSON.parse(value.unfinishedBefore),
    );
    const summary = validateLatestCompletedSummary(
      JSON.parse(value.completedAfter),
    );
    const completed = summary?.results;
    if (summary?.sessionId && summary.sessionId !== value.sessionId)
      return null;
    const serverBacked = value.serverBacked === true;
    const progressAfter = serverBacked
      ? null
      : typeof value.progressAfter === "string"
        ? validatePracticeProgressEvidence(JSON.parse(value.progressAfter))
        : null;
    const progressBefore = progressBeforeOrEmpty(value.progressBefore);
    const hasContribution = completed
      ? hasProgressContribution(completed)
      : false;
    if (
      !unfinished ||
      unfinished.sessionId !== value.sessionId ||
      !completed ||
      JSON.stringify(corePlanOf(unfinished)) !==
        JSON.stringify(summary?.plan) ||
      (!serverBacked && (!progressAfter || !hasContribution)) ||
      (serverBacked && value.progressAfter !== value.progressBefore) ||
      ("status" in unfinished
        ? expectedUnfinishedForFinish(unfinished, null, completed)
        : expectedUnfinishedForFinish(
            {
              sessionId: unfinished.sessionId,
              ...(!unfinished.mode || unfinished.mode === "pack"
                ? {
                    problemIds: unfinished.problemIds,
                    ...(corePlanOf(unfinished)
                      ? { plan: corePlanOf(unfinished) }
                      : {}),
                  }
                : {}),
              ...("mode" in unfinished && unfinished.mode !== "pack"
                ? {
                    mode: unfinished.mode,
                    problemId: unfinished.problemIds[0],
                  }
                : unfinished.mode === "pack"
                  ? { mode: "pack" as const }
                  : {}),
              activeProblemIndex: unfinished.activeProblemIndex,
              completedResults: unfinished.completedResults,
            } as ActivePracticeSessionState,
            restoreAnswerState(unfinished),
            completed,
          )) !== value.unfinishedBefore ||
      (!serverBacked &&
        JSON.stringify(progressAfterResults(progressBefore, completed)) !==
          value.progressAfter)
    )
      return null;
    return value as PendingPracticeProgressFinish;
  } catch {
    return null;
  }
}

function reconcilePendingPracticeProgressFinish(
  store: Storage,
  expectedSessionId: string,
  expectedUnfinished: string,
  completedAfter: string,
): "ready" | "completed" | "unresolved" {
  let raw: string | null;
  try {
    raw = store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY);
  } catch {
    return "unresolved";
  }
  if (raw === null) return "ready";
  const pending = readPendingPracticeProgressFinish(raw);
  if (!pending) return "unresolved";

  const before = {
    unfinished: pending.unfinishedBefore,
    completed: pending.completedBefore,
    progress: pending.progressBefore,
  };
  const after = {
    unfinished: null,
    completed: pending.completedAfter,
    progress: pending.progressAfter,
  };
  const current = readPracticeFinishValues(store);
  if (!current) return "unresolved";
  if (current.unfinished === null && pending.sessionId !== expectedSessionId)
    return "unresolved";
  const sameEpisode =
    pending.sessionId === expectedSessionId &&
    pending.unfinishedBefore === expectedUnfinished &&
    pending.completedAfter === completedAfter;

  if (
    current.completed === after.completed &&
    current.progress === after.progress
  ) {
    const canCompleteThisEpisode =
      sameEpisode &&
      (current.unfinished === null || current.unfinished === before.unfinished);
    if (
      current.unfinished === before.unfinished &&
      (!sameEpisode ||
        !writeAndConfirm(store, PRACTICE_SESSION_STORAGE_KEY, null))
    )
      return "unresolved";
    if (!writeAndConfirm(store, PRACTICE_PROGRESS_FINISH_PENDING_KEY, null))
      return "unresolved";
    return canCompleteThisEpisode ? "completed" : "ready";
  }

  if (!restorePracticeFinishValues(store, before, after)) return "unresolved";
  return writeAndConfirm(store, PRACTICE_PROGRESS_FINISH_PENDING_KEY, null)
    ? "ready"
    : "unresolved";
}

// Called only while the shared Practice mutation lock is held. Keep the
// legacy pending marker until the server acknowledges its resulting bytes.
export function recoverLegacyFinishBeforeImportInsideLock(
  store: Storage,
): { sessionId: string; pendingRaw: string } | null {
  assertNoUnsupportedPracticeStateInsideLock(store);
  const pendingRaw = store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY);
  if (pendingRaw === null) return null;
  const pending = readPendingPracticeProgressFinish(pendingRaw);
  if (!pending) throw new Error("Practice Finish recovery is unresolved.");
  if (pending.serverBacked) return null;
  if (pending.progressBefore !== null) {
    let priorEvidence: PracticeProgressEvidence | null;
    try {
      priorEvidence = validatePracticeProgressEvidence(
        JSON.parse(pending.progressBefore),
      );
    } catch {
      priorEvidence = null;
    }
    if (!priorEvidence)
      throw new Error("Legacy Progress data could not be verified.");
  }
  const current = readPracticeFinishValues(store);
  if (
    !current ||
    (current.unfinished !== pending.unfinishedBefore &&
      current.unfinished !== null) ||
    (current.completed !== pending.completedBefore &&
      current.completed !== pending.completedAfter) ||
    (current.progress !== pending.progressBefore &&
      current.progress !== pending.progressAfter)
  )
    throw new Error("Practice Finish recovery is unresolved.");
  if (
    !writeAndConfirm(
      store,
      PRACTICE_LATEST_COMPLETED_STORAGE_KEY,
      pending.completedAfter,
    ) ||
    !writeAndConfirm(
      store,
      PROGRESS_EVIDENCE_STORAGE_KEY,
      pending.progressAfter,
    ) ||
    !writeAndConfirm(store, PRACTICE_SESSION_STORAGE_KEY, null)
  )
    throw new Error("Practice Finish recovery is unresolved.");
  return { sessionId: pending.sessionId, pendingRaw };
}

export function acknowledgeLegacyFinishImportInsideLock(
  store: Storage,
  pendingRaw: string,
): boolean {
  return (
    store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) === pendingRaw &&
    writeAndConfirm(store, PRACTICE_PROGRESS_FINISH_PENDING_KEY, null)
  );
}

// Plan legacy recovery against a private in-memory copy. The caller publishes
// this copy only after authenticated baseline acknowledgement, in one IDB commit.
export function prepareCanonicalLegacyImportInsideLock(store: Storage) {
  assertNoUnsupportedPracticeStateInsideLock(store);
  const pendingRaw = store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY);
  const requestRaw = store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY);
  const pending =
    pendingRaw === null ? null : readPendingPracticeProgressFinish(pendingRaw);
  const request =
    requestRaw === null ? null : readServerPracticeFinishRequest(requestRaw);
  if ((pendingRaw !== null && !pending) || (requestRaw !== null && !request))
    throw new Error("Legacy Finish is unresolved.");
  if (pending && !pending.serverBacked) {
    if (request) throw new Error("Conflicting legacy Finish intents.");
    const recovered = recoverLegacyFinishBeforeImportInsideLock(store);
    if (
      !recovered ||
      !acknowledgeLegacyFinishImportInsideLock(store, recovered.pendingRaw)
    )
      throw new Error("Legacy Finish is unresolved.");
    return recovered.sessionId;
  }
  if (
    pending &&
    (!request ||
      pending.sessionId !== request.sessionId ||
      pending.unfinishedBefore !== request.unfinishedBefore ||
      pending.completedBefore !== request.completedBefore ||
      pending.completedAfter !== request.completedAfter ||
      pending.progressBefore !== request.progressBefore)
  )
    throw new Error("Legacy server Finish is unresolved.");
  if (request) {
    const values = readPracticeFinishValues(store);
    if (
      !values ||
      (values.unfinished !== null &&
        values.unfinished !== request.unfinishedBefore) ||
      (values.completed !== request.completedBefore &&
        values.completed !== request.completedAfter) ||
      values.progress !== request.progressBefore
    )
      throw new Error("Legacy server Finish is unresolved.");
    store.setItem(PRACTICE_SESSION_STORAGE_KEY, request.unfinishedBefore);
    if (request.completedBefore === null)
      store.removeItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY);
    else
      store.setItem(
        PRACTICE_LATEST_COMPLETED_STORAGE_KEY,
        request.completedBefore,
      );
    store.removeItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY);
  }
  return null;
}

// The outbox and Summary share the canonical transaction boundary. Network
// work is outside IDB transactions; the existing lock order still spans Finish.
async function completeCanonicalPracticeSession(
  session: ActivePracticeSessionState | FinishedPracticeSessionState,
  answer: PracticeAnswerState | null,
  results: readonly PracticeSessionResult[],
  store: Storage,
  serverPersist: (request: ServerPracticeFinishPayload) => Promise<unknown>,
): Promise<PracticeFinishOutcome> {
  let outcome: PracticeFinishOutcome = "blocked";
  try {
    if (!navigator.locks?.request) return outcome;
    return await withLocalIdentityRead(() =>
      navigator.locks.request(
        PRACTICE_SESSION_MUTATION_LOCK,
        { mode: "exclusive" },
        async () => {
          await assertCanonicalStorageCurrent(store);
          assertNoUnsupportedPracticeStateInsideLock(store);
          const expected = expectedUnfinishedForFinish(
            session,
            answer,
            results,
          );
          const existingRaw = store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY);
          let request =
            existingRaw === null
              ? null
              : readServerPracticeFinishRequest(existingRaw);
          if (existingRaw !== null) outcome = "outcome-unknown";
          if (
            !expected ||
            store.getItem(PRACTICE_SESSION_STORAGE_KEY) !== expected ||
            store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null ||
            (existingRaw !== null &&
              (!request ||
                request.sessionId !== session.sessionId ||
                request.unfinishedBefore !== expected))
          )
            return outcome;
          if (!request) {
            const completedAfter = serializeLatestCompletedSummary(
              results,
              session.sessionId,
              session.mode === "review" ? "review" : undefined,
              corePlanOf(session),
            );
            const contributions = finishContributions(
              results,
              corePlanOf(session),
            );
            const episodeMode = "mode" in session ? session.mode : "core";
            const episodeFacts = completedEpisodeFacts(
              results,
              corePlanOf(session),
            );
            if (
              !validateLatestCompletedResults(
                results,
                session.mode === "review" ? "review" : undefined,
                corePlanOf(session),
              ) ||
              !validateCompletedEpisode(episodeMode, episodeFacts) ||
              contributions.length >
                (corePlanOf(session)?.version === 2 ? 5 : 2)
            )
              return outcome;
            request = {
              version: finishVersion(corePlanOf(session)),
              sessionId: session.sessionId,
              contributions,
              episodeMode,
              episodeFacts,
              unfinishedBefore: expected,
              completedBefore: store.getItem(
                PRACTICE_LATEST_COMPLETED_STORAGE_KEY,
              ),
              progressBefore: store.getItem(PROGRESS_EVIDENCE_STORAGE_KEY),
              completedAfter,
            };
          }
          const intent = request;
          const raw = existingRaw ?? JSON.stringify(intent);
          if (
            !readServerPracticeFinishRequest(raw) ||
            store.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY) !==
              intent.completedBefore ||
            store.getItem(PROGRESS_EVIDENCE_STORAGE_KEY) !==
              intent.progressBefore
          )
            return outcome;
          // Even replay obtains a transaction-completed revision before transport.
          await mutateCanonicalStorage(store, (draft, record) => {
            if (
              draft.getItem(PRACTICE_SESSION_STORAGE_KEY) !==
                intent.unfinishedBefore ||
              draft.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== existingRaw
            )
              throw new CanonicalPersistenceError("conflict");
            if (record.sessionId === null) {
              if (Object.hasOwn(record.operations, intent.sessionId))
                throw new CanonicalPersistenceError("conflict");
              record.operations[intent.sessionId] = "restored";
              record.sessionId = intent.sessionId;
            }
            if (record.sessionId !== intent.sessionId)
              throw new CanonicalPersistenceError("conflict");
            draft.setItem(PRACTICE_SERVER_FINISH_REQUEST_KEY, raw);
          });
          const intentRevision = canonicalStorageRevision(store);
          outcome = "outcome-unknown";
          await serverPersist({
            ...(intent.version ? { version: intent.version } : {}),
            sessionId: intent.sessionId,
            contributions: intent.contributions,
            ...(intent.adaptiveFacts
              ? { adaptiveFacts: intent.adaptiveFacts }
              : {}),
            ...(intent.episodeFacts
              ? {
                  episodeMode: intent.episodeMode,
                  episodeFacts: intent.episodeFacts,
                }
              : {}),
          });
          outcome = "reconciliation-pending";
          // A stale identity lease/revision cannot consume the immutable request.
          await mutateCanonicalStorage(
            store,
            (draft, record) => {
              if (
                record.sessionId !== intent.sessionId ||
                draft.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== raw ||
                draft.getItem(PRACTICE_SESSION_STORAGE_KEY) !==
                  intent.unfinishedBefore ||
                draft.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY) !==
                  intent.completedBefore ||
                draft.getItem(PROGRESS_EVIDENCE_STORAGE_KEY) !==
                  intent.progressBefore ||
                draft.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null
              )
                throw new CanonicalPersistenceError("conflict");
              draft.setItem(
                PRACTICE_LATEST_COMPLETED_STORAGE_KEY,
                intent.completedAfter,
              );
              draft.removeItem(PRACTICE_SESSION_STORAGE_KEY);
              draft.removeItem(PRACTICE_SERVER_FINISH_REQUEST_KEY);
              draft.removeItem(PROGRESS_EVIDENCE_STORAGE_KEY);
              record.sessionId = null;
            },
            intentRevision,
          );
          return "completed";
        },
      ),
    );
  } catch {
    return outcome;
  }
}

export async function completeServerBackedPracticeSession(
  session: ActivePracticeSessionState | FinishedPracticeSessionState,
  answer: PracticeAnswerState | null,
  results: readonly PracticeSessionResult[],
  storage: Storage | undefined,
  serverPersist: (request: ServerPracticeFinishPayload) => Promise<unknown>,
): Promise<PracticeFinishOutcome> {
  let outcome: PracticeFinishOutcome = "blocked";
  try {
    if (
      ("status" in session && !validatePracticeSessionSnapshot(session)) ||
      (!("status" in session) && !answer)
    )
      return outcome;
    const store = storage ?? captureLearnerStorage();
    if (isCanonicalStorage(store))
      return await completeCanonicalPracticeSession(
        session,
        answer,
        results,
        store,
        serverPersist,
      );
    if (plannedCourse(corePlanOf(session))) return outcome;
    return await withPracticeSessionLock(async (store) => {
      if (hasUnsupportedPracticeState(store)) return outcome;
      const requestRaw = store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY);
      let request =
        requestRaw === null
          ? null
          : readServerPracticeFinishRequest(requestRaw);
      if (
        requestRaw !== null &&
        (!request || request.sessionId !== session.sessionId)
      )
        return outcome;
      // A stored request may have committed on an earlier attempt. Only an
      // authenticated replay of these exact facts can settle that uncertainty.
      if (request) outcome = "outcome-unknown";
      if (!request) {
        const completedAfter = serializeLatestCompletedSummary(
          results,
          session.sessionId,
          session.mode === "review" ? "review" : undefined,
          corePlanOf(session),
        );
        const unfinishedBefore = expectedUnfinishedForFinish(
          session,
          answer,
          results,
        );
        const before = readPracticeFinishValues(store);
        const contributions = finishContributions(results, corePlanOf(session));
        const episodeMode = "mode" in session ? session.mode : "core";
        const episodeFacts = completedEpisodeFacts(
          results,
          corePlanOf(session),
        );
        if (
          !validateLatestCompletedResults(
            results,
            session.mode === "review" ? "review" : undefined,
            corePlanOf(session),
          ) ||
          !validateCompletedEpisode(episodeMode, episodeFacts) ||
          !unfinishedBefore ||
          !before ||
          before.unfinished !== unfinishedBefore ||
          store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) !== null ||
          contributions.length > (corePlanOf(session)?.version === 2 ? 5 : 2)
        )
          return outcome;
        request = {
          sessionId: session.sessionId,
          contributions,
          version: 2,
          episodeMode,
          episodeFacts,
          unfinishedBefore,
          completedBefore: before.completed,
          progressBefore: before.progress,
          completedAfter,
        };
        if (
          !writeAndConfirm(
            store,
            PRACTICE_SERVER_FINISH_REQUEST_KEY,
            JSON.stringify(request),
          )
        )
          return outcome;
      }

      const reconciliation = reconcilePendingPracticeProgressFinish(
        store,
        request.sessionId,
        request.unfinishedBefore,
        request.completedAfter,
      );
      if (reconciliation === "unresolved") return outcome;

      const before = readPracticeFinishValues(store);
      if (!before) return outcome;
      const alreadyFinalized =
        reconciliation === "completed" ||
        (before.unfinished === null &&
          before.completed === request.completedAfter &&
          before.progress === request.progressBefore);
      if (!alreadyFinalized) {
        if (
          before.completed !== request.completedBefore ||
          before.progress !== request.progressBefore ||
          before.unfinished === null
        )
          return outcome;
        const current = validatePracticeSessionSnapshot(
          JSON.parse(before.unfinished),
        );
        if (current?.sessionId !== request.sessionId) return outcome;
      }

      outcome = "outcome-unknown";
      await serverPersist({
        ...(request.version === 2 ? { version: 2 as const } : {}),
        sessionId: request.sessionId,
        contributions: request.contributions,
        ...(request.adaptiveFacts
          ? { adaptiveFacts: request.adaptiveFacts }
          : {}),
        ...(request.episodeFacts
          ? {
              episodeMode: request.episodeMode,
              episodeFacts: request.episodeFacts,
            }
          : {}),
      });
      outcome = "reconciliation-pending";
      const unchanged = readPracticeFinishValues(store);
      if (alreadyFinalized) {
        if (
          !unchanged ||
          unchanged.unfinished !== null ||
          unchanged.completed !== request.completedAfter ||
          unchanged.progress !== request.progressBefore
        )
          return outcome;
        return writeAndConfirm(store, PRACTICE_SERVER_FINISH_REQUEST_KEY, null)
          ? "completed"
          : outcome;
      }
      if (
        !unchanged ||
        unchanged.unfinished !== before.unfinished ||
        unchanged.completed !== before.completed ||
        unchanged.progress !== before.progress
      )
        return outcome;
      if (
        before.unfinished !== request.unfinishedBefore &&
        !writeAndConfirm(
          store,
          PRACTICE_SESSION_STORAGE_KEY,
          request.unfinishedBefore,
        )
      )
        return outcome;

      const pending: PendingPracticeProgressFinish = {
        sessionId: request.sessionId,
        unfinishedBefore: request.unfinishedBefore,
        completedBefore: request.completedBefore,
        progressBefore: request.progressBefore,
        completedAfter: request.completedAfter,
        progressAfter: request.progressBefore,
        serverBacked: true,
      };
      if (
        !writeAndConfirm(
          store,
          PRACTICE_PROGRESS_FINISH_PENDING_KEY,
          JSON.stringify(pending),
        )
      )
        return outcome;
      const original = {
        unfinished: request.unfinishedBefore,
        completed: request.completedBefore,
        progress: request.progressBefore,
      };
      const after = {
        unfinished: null,
        completed: request.completedAfter,
        progress: request.progressBefore,
      };
      const rollback = () => {
        if (restorePracticeFinishValues(store, original, after))
          writeAndConfirm(store, PRACTICE_PROGRESS_FINISH_PENDING_KEY, null);
        return outcome;
      };
      const completed = validateLatestCompletedSummary(
        JSON.parse(request.completedAfter),
      );
      if (
        !completed ||
        !saveLatestCompletedResults(
          completed.results,
          store,
          completed.sessionId ?? undefined,
          completed.mode,
          completed.plan,
        )
      )
        return rollback();
      if (!clearPracticeSessionSnapshotInsideLock(store)) return rollback();
      const durable = readPracticeFinishValues(store);
      if (
        !durable ||
        durable.unfinished !== null ||
        durable.completed !== request.completedAfter ||
        durable.progress !== request.progressBefore
      )
        return rollback();
      return writeAndConfirm(
        store,
        PRACTICE_PROGRESS_FINISH_PENDING_KEY,
        null,
      ) && writeAndConfirm(store, PRACTICE_SERVER_FINISH_REQUEST_KEY, null)
        ? "completed"
        : outcome;
    }, store);
  } catch {
    return outcome;
  }
}

export function completePracticeSession(
  session: ActivePracticeSessionState,
  answer: PracticeAnswerState,
  results: readonly PracticeSessionResult[],
  storage?: Storage,
): Promise<boolean>;
export function completePracticeSession(
  session: FinishedPracticeSessionState,
  answer: null,
  results: readonly PracticeSessionResult[],
  storage?: Storage,
): Promise<boolean>;
export async function completePracticeSession(
  session: ActivePracticeSessionState | FinishedPracticeSessionState,
  answer: PracticeAnswerState | null,
  results: readonly PracticeSessionResult[],
  storage?: Storage,
): Promise<boolean> {
  if (
    session.mode === "review" ||
    (corePlanOf(session)?.version ?? 1) > 1 ||
    !validateLatestCompletedResults(results)
  )
    return false;
  if ("status" in session && !validatePracticeSessionSnapshot(session))
    return false;
  if (!("status" in session) && !answer) return false;

  const expectedUnfinished = expectedUnfinishedForFinish(
    session,
    answer,
    results,
  );
  if (expectedUnfinished === null) return false;
  let store: Storage;
  try {
    store = storage ?? captureLearnerStorage();
  } catch {
    return false;
  }
  if (expectedUnfinished === null || isCanonicalStorage(store)) return false;
  try {
    return await withPracticeSessionLock(async (store) => {
      if (hasUnsupportedPracticeState(store)) return false;
      if (store.getItem(PRACTICE_SERVER_FINISH_REQUEST_KEY) !== null)
        return false;
      const completedAfter = JSON.stringify(results);
      const hasContribution = hasProgressContribution(results);
      const beforeReconciliation = readPracticeFinishValues(store);
      if (!beforeReconciliation) return false;
      if (beforeReconciliation.unfinished !== null) {
        try {
          const persisted = validatePracticeSessionSnapshot(
            JSON.parse(beforeReconciliation.unfinished),
          );
          if (
            !persisted ||
            persisted.sessionId !== session.sessionId ||
            JSON.stringify(persisted) !== expectedUnfinished
          )
            return false;
        } catch {
          return false;
        }
      }
      const reconciliation = reconcilePendingPracticeProgressFinish(
        store,
        session.sessionId,
        expectedUnfinished,
        completedAfter,
      );
      if (reconciliation === "completed") return true;
      if (reconciliation === "unresolved") return false;

      const before = readPracticeFinishValues(store);
      if (!before?.unfinished) return false;
      try {
        const persisted = validatePracticeSessionSnapshot(
          JSON.parse(before.unfinished),
        );
        if (!persisted || JSON.stringify(persisted) !== expectedUnfinished)
          return false;
      } catch {
        return false;
      }

      if (hasContribution) {
        const progress = progressBeforeOrEmpty(before.progress);
        const nextProgress = progressAfterResults(progress, results);
        if (!nextProgress) return false;
        const after = {
          unfinished: null,
          completed: completedAfter,
          progress: JSON.stringify(nextProgress),
        };
        const pending: PendingPracticeProgressFinish = {
          sessionId: session.sessionId,
          unfinishedBefore: before.unfinished,
          completedBefore: before.completed,
          progressBefore: before.progress,
          completedAfter,
          progressAfter: after.progress,
        };
        const pendingRaw = JSON.stringify(pending);
        if (
          !writeAndConfirm(
            store,
            PRACTICE_PROGRESS_FINISH_PENDING_KEY,
            pendingRaw,
          )
        )
          return false;
        const stillCurrent = readPracticeFinishValues(store);
        if (
          !stillCurrent ||
          stillCurrent.unfinished !== before.unfinished ||
          stillCurrent.completed !== before.completed ||
          stillCurrent.progress !== before.progress
        ) {
          try {
            if (
              store.getItem(PRACTICE_PROGRESS_FINISH_PENDING_KEY) === pendingRaw
            )
              writeAndConfirm(
                store,
                PRACTICE_PROGRESS_FINISH_PENDING_KEY,
                null,
              );
          } catch {
            // Leave the pending record to block an uncertain retry.
          }
          return false;
        }

        const rollback = () => {
          if (restorePracticeFinishValues(store, before, after))
            writeAndConfirm(store, PRACTICE_PROGRESS_FINISH_PENDING_KEY, null);
          return false;
        };
        if (!clearPracticeSessionSnapshotInsideLock(store)) {
          return rollback();
        }
        const cleared = readPracticeFinishValues(store);
        if (
          !cleared ||
          cleared.unfinished !== null ||
          cleared.completed !== before.completed ||
          cleared.progress !== before.progress
        )
          return rollback();
        if (!saveLatestCompletedResults(results, store)) {
          return rollback();
        }
        const completed = readPracticeFinishValues(store);
        if (
          !completed ||
          completed.unfinished !== null ||
          completed.completed !== after.completed ||
          completed.progress !== before.progress
        )
          return rollback();
        try {
          store.setItem(PROGRESS_EVIDENCE_STORAGE_KEY, after.progress);
        } catch {
          // Read back before deciding whether the write succeeded.
        }
        const durable = readPracticeFinishValues(store);
        if (
          !durable ||
          durable.unfinished !== after.unfinished ||
          durable.completed !== after.completed ||
          durable.progress !== after.progress
        )
          return rollback();
        return writeAndConfirm(
          store,
          PRACTICE_PROGRESS_FINISH_PENDING_KEY,
          null,
        );
      }

      if (!clearPracticeSessionSnapshotInsideLock(store)) return false;
      if (saveLatestCompletedResults(results, store)) return true;
      try {
        if (store.getItem(PRACTICE_SESSION_STORAGE_KEY) === null)
          writeAndConfirm(
            store,
            PRACTICE_SESSION_STORAGE_KEY,
            before.unfinished,
          );
      } catch {
        // Leave the current storage value untouched when it cannot be inspected.
      }
      return false;
    }, store);
  } catch {
    return false;
  }
}

export function restoreAnswerState(
  snapshot: PracticeSessionSnapshot,
): PracticeAnswerState {
  const lastSubmission = snapshot.activePractice.submissions.at(-1);
  if ("selectedOptionIds" in snapshot && snapshot.selectedOptionIds) {
    const answer = JSON.stringify(snapshot.selectedOptionIds);
    return {
      practice: snapshot.activePractice,
      selectedOptionIds: snapshot.selectedOptionIds,
      status:
        lastSubmission && answer === lastSubmission.answer
          ? lastSubmission.outcome
          : "typing",
    };
  }
  return {
    practice: snapshot.activePractice,
    rawAnswer: snapshot.rawAnswer ?? "",
    status:
      lastSubmission && snapshot.rawAnswer === lastSubmission.answer
        ? lastSubmission.outcome
        : "typing",
  };
}

export function getStoredProblemTitle(
  snapshot: PracticeSessionSnapshot,
): string {
  return "mode" in snapshot && snapshot.mode !== "pack"
    ? storedAdaptiveProblem(snapshot.problemIds[0])!.title
    : snapshot.mode === "pack"
      ? storedPackProblems(snapshot.problemIds)![snapshot.activeProblemIndex]
          .title
      : storedCoreProblem(snapshot.problemIds[snapshot.activeProblemIndex])
          .title;
}

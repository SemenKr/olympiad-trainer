"use server";

import type { LearnerProgressInterpretation } from "../../modules/practice/application/reasoning-checkpoint";
import { resolveExpectedLearnerFromCookie } from "../../modules/practice/server/learner-identity";
import type { LocalLearnerOwner } from "../../modules/learner/local-owner-context";
import {
  importLegacyProgress,
  readReviewAvailability,
  readAdaptiveCorePlan,
  startReview,
  persistFinishContributions,
  readAdaptiveRecommendation,
  readLearnerProgress,
  readRecentPracticeEpisodes,
  readNextUsefulProblem,
  readPracticeJourneyFinish,
  readPracticeJourneyTotal,
  readCompletedPackIds,
  reserveCoursePractice,
  cancelCoursePracticeStart,
  readCourseProgress,
  readCatalogCompletion,
} from "../../modules/practice/server/learner-progress-persistence";
import { adaptiveCoreAdmissionEnabled } from "../../modules/practice/server/adaptive-core-admission";
import { getLearnerSafePracticeProblem } from "../../modules/practice/server/problem-catalog";
import {
  coursePracticeAdmissionEnabled,
  coursePracticeStartEnabled,
} from "../../modules/practice/server/russian-practice-admission";
import {
  isCoursePracticeSubject,
  readPracticeSubject,
  type PracticeSubject,
  type CoursePracticeSubject,
  type CoursePracticePlanVersion,
} from "../../modules/practice/domain/practice-course";
import { SELECTED_PRACTICE_VERSION } from "../../modules/practice/application/completed-practice-episode";
import { canStartCatalogTask } from "../../modules/practice/server/task-catalog";
import type { PracticeJourneyFinish } from "../../modules/practice/application/practice-journey";
import { supervisedCourseAdmissionEnabled } from "../../modules/practice/server/supervised-course-admission";
import { isSupervisedCourseSubject } from "../../modules/practice/domain/supervised-course-route";

export async function importBrowserProgressEvidence(
  raw: string | null,
  expected: LocalLearnerOwner,
): Promise<void> {
  const learnerId = await resolveExpectedLearnerFromCookie(expected);
  await importLegacyProgress(learnerId, raw);
}

export async function persistPracticeFinishEvidence(
  sessionId: string,
  contributions: unknown,
  adaptiveFacts?: unknown,
  episode?: unknown,
  expected?: LocalLearnerOwner,
  requestVersion?:
    2 | CoursePracticePlanVersion | typeof SELECTED_PRACTICE_VERSION,
): Promise<PracticeJourneyFinish | null> {
  const learnerId = await resolveExpectedLearnerFromCookie(expected!);
  return persistFinishContributions(
    learnerId,
    sessionId,
    contributions,
    adaptiveFacts,
    episode,
    requestVersion,
  );
}

export async function readServerPracticeJourney(expected: LocalLearnerOwner) {
  return readPracticeJourneyTotal(
    await resolveExpectedLearnerFromCookie(expected),
  );
}

export async function readServerLearningPath(expected: LocalLearnerOwner) {
  return readCompletedPackIds(await resolveExpectedLearnerFromCookie(expected));
}

export async function readServerPracticeJourneyFinish(
  sessionId: string,
  expected: LocalLearnerOwner,
) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      sessionId,
    )
  )
    return null;
  return readPracticeJourneyFinish(
    await resolveExpectedLearnerFromCookie(expected),
    sessionId,
  );
}

export async function readServerNextUsefulProblem(expected: LocalLearnerOwner) {
  const learnerId = await resolveExpectedLearnerFromCookie(expected);
  return readNextUsefulProblem(learnerId);
}

export async function readServerAdaptiveRecommendation(
  expected: LocalLearnerOwner,
) {
  const learnerId = await resolveExpectedLearnerFromCookie(expected);
  return readAdaptiveRecommendation(learnerId);
}

export async function prepareServerAdaptiveCore(
  length: unknown,
  expected: LocalLearnerOwner,
) {
  if (!adaptiveCoreAdmissionEnabled()) return { status: "disabled" as const };
  if (length !== 3 && length !== 5 && length !== 10)
    throw new Error("Invalid Practice length.");
  const owner = await resolveExpectedLearnerFromCookie(expected);
  const plan = await readAdaptiveCorePlan(owner, length);
  return {
    status: "ready" as const,
    plan,
    problems: plan.problemIds.map(getLearnerSafePracticeProblem),
  };
}

export async function readServerProgress(
  expected: LocalLearnerOwner,
): Promise<
  readonly [
    LearnerProgressInterpretation,
    LearnerProgressInterpretation,
    LearnerProgressInterpretation,
  ]
> {
  const learnerId = await resolveExpectedLearnerFromCookie(expected);
  return readLearnerProgress(learnerId);
}

export async function readServerRecentPracticeEpisodes(
  expected: LocalLearnerOwner,
) {
  const learnerId = await resolveExpectedLearnerFromCookie(expected);
  return readRecentPracticeEpisodes(learnerId);
}

export async function readServerReviewAvailability(
  expected: LocalLearnerOwner,
) {
  return readReviewAvailability(
    await resolveExpectedLearnerFromCookie(expected),
  );
}

export async function startServerReview(expected: LocalLearnerOwner) {
  return startReview(await resolveExpectedLearnerFromCookie(expected));
}

function requireCourseSubject(
  value: unknown,
): asserts value is CoursePracticeSubject {
  if (!isCoursePracticeSubject(value))
    throw new Error("Invalid practice course.");
}

export async function prepareCoursePractice(
  sessionId: string,
  expected: LocalLearnerOwner,
  subject: CoursePracticeSubject,
  admissions?: true,
) {
  requireCourseSubject(subject);
  if (
    admissions !== undefined &&
    (admissions !== true || !isSupervisedCourseSubject(subject))
  )
    throw new Error("Invalid supervised Practice start.");
  const owner = await resolveExpectedLearnerFromCookie(expected);
  const plan = await reserveCoursePractice(
    owner,
    sessionId,
    coursePracticeStartEnabled(subject) ||
      (admissions === true && supervisedCourseAdmissionEnabled(subject)),
    subject,
    admissions,
  );
  return { plan, problems: plan.problemIds.map(getLearnerSafePracticeProblem) };
}

export async function prepareSelectedPractice(
  sessionId: string,
  expected: LocalLearnerOwner,
  subject: PracticeSubject,
  problemId: string,
) {
  if (!readPracticeSubject("5", subject) || typeof problemId !== "string")
    throw new Error("Invalid selected Practice.");
  const owner = await resolveExpectedLearnerFromCookie(expected);
  const plan = await reserveCoursePractice(
    owner,
    sessionId,
    canStartCatalogTask(subject),
    subject,
    undefined,
    problemId,
  );
  return {
    plan,
    problems: plan.problemIds.map((id) => ({
      ...getLearnerSafePracticeProblem(id),
      reasoningCheckpoint: undefined,
    })),
  };
}

export async function readServerCatalogCompletion(
  expected: LocalLearnerOwner,
  subject: PracticeSubject,
) {
  if (!readPracticeSubject("5", subject))
    throw new Error("Invalid practice course.");
  return readCatalogCompletion(
    await resolveExpectedLearnerFromCookie(expected),
    subject,
  );
}

export async function readServerCourseProgress(
  expected: LocalLearnerOwner,
  subject: CoursePracticeSubject,
) {
  requireCourseSubject(subject);
  const owner = await resolveExpectedLearnerFromCookie(expected);
  const [progress, history, totalXp] = await Promise.all([
    readCourseProgress(owner, subject),
    readRecentPracticeEpisodes(owner, subject),
    readPracticeJourneyTotal(owner),
  ]);
  return { progress, history, totalXp };
}

export async function cancelServerCourseStart(
  sessionId: string,
  expected: LocalLearnerOwner,
  subject: PracticeSubject,
) {
  if (!readPracticeSubject("5", subject))
    throw new Error("Invalid practice course.");
  await cancelCoursePracticeStart(
    await resolveExpectedLearnerFromCookie(expected),
    sessionId,
    subject === "mathematics" ||
      coursePracticeAdmissionEnabled(subject) ||
      supervisedCourseAdmissionEnabled(subject),
    subject,
  );
}

// Keep the previous server-action signatures available to existing Russian clients.
export async function prepareRussianPractice(
  sessionId: string,
  expected: LocalLearnerOwner,
) {
  return prepareCoursePractice(sessionId, expected, "russian");
}

export async function readServerRussianProgress(expected: LocalLearnerOwner) {
  return readServerCourseProgress(expected, "russian");
}

export async function cancelServerRussianStart(
  sessionId: string,
  expected: LocalLearnerOwner,
) {
  return cancelServerCourseStart(sessionId, expected, "russian");
}

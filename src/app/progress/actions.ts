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
  reserveRussianPractice,
  cancelRussianPracticeStart,
  readRussianProgress,
} from "../../modules/practice/server/learner-progress-persistence";
import { adaptiveCoreAdmissionEnabled } from "../../modules/practice/server/adaptive-core-admission";
import { getLearnerSafePracticeProblem } from "../../modules/practice/server/problem-catalog";
import { russianPracticeAdmissionEnabled } from "../../modules/practice/server/russian-practice-admission";
import type { PracticeJourneyFinish } from "../../modules/practice/application/practice-journey";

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
  requestVersion?: 2 | 3,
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

export async function prepareRussianPractice(
  sessionId: string,
  expected: LocalLearnerOwner,
) {
  const owner = await resolveExpectedLearnerFromCookie(expected);
  const plan = await reserveRussianPractice(
    owner,
    sessionId,
    russianPracticeAdmissionEnabled(),
  );
  return { plan, problems: plan.problemIds.map(getLearnerSafePracticeProblem) };
}

export async function readServerRussianProgress(expected: LocalLearnerOwner) {
  const owner = await resolveExpectedLearnerFromCookie(expected);
  const [progress, history, totalXp] = await Promise.all([
    readRussianProgress(owner),
    readRecentPracticeEpisodes(owner, "russian"),
    readPracticeJourneyTotal(owner),
  ]);
  return { progress, history, totalXp };
}

export async function cancelServerRussianStart(
  sessionId: string,
  expected: LocalLearnerOwner,
) {
  await cancelRussianPracticeStart(
    await resolveExpectedLearnerFromCookie(expected),
    sessionId,
    russianPracticeAdmissionEnabled(),
  );
}

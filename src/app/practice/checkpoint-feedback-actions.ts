"use server";

import type { LocalLearnerOwner } from "../../modules/learner/local-owner-context";
import { resolveExpectedLearnerFromCookie } from "../../modules/practice/server/learner-identity";
import {
  isKnownReasoningCheckpointId,
  practiceCheckpointId,
} from "../../modules/practice/application/reasoning-checkpoint";
import { adaptiveCoreAdmissionEnabled } from "../../modules/practice/server/adaptive-core-admission";
import { getIncorrectCheckpointFeedback } from "../../modules/practice/server/checkpoint-feedback-content";
import { requireSimulationAssistanceAllowed } from "../../modules/simulation/server/assistance-guard";
import { verifyPersistedReasoningCheckpointObservation } from "./actions";

async function requireIncorrectCheckpointFeedback(
  problemId: unknown,
  observation: unknown,
  summary: unknown,
  owner: LocalLearnerOwner,
) {
  if (!adaptiveCoreAdmissionEnabled())
    throw new Error("Checkpoint feedback is unavailable.");
  if (
    typeof problemId !== "string" ||
    typeof observation !== "object" ||
    observation === null ||
    !("checkpointId" in observation) ||
    !isKnownReasoningCheckpointId(observation.checkpointId) ||
    observation.checkpointId !== practiceCheckpointId(problemId) ||
    !("selectedOptionId" in observation) ||
    (observation.selectedOptionId !== "A" &&
      observation.selectedOptionId !== "B" &&
      observation.selectedOptionId !== "C") ||
    !("outcome" in observation) ||
    observation.outcome !== "incorrect" ||
    !("validSubmissionCountAtSubmit" in observation) ||
    typeof observation.validSubmissionCountAtSubmit !== "number" ||
    !Number.isSafeInteger(observation.validSubmissionCountAtSubmit) ||
    observation.validSubmissionCountAtSubmit < 1 ||
    typeof summary !== "object" ||
    summary === null ||
    !("validSubmissionCount" in summary) ||
    typeof summary.validSubmissionCount !== "number" ||
    observation.validSubmissionCountAtSubmit > summary.validSubmissionCount ||
    !("solutionExposure" in summary) ||
    summary.solutionExposure !== null
  )
    throw new Error("Invalid checkpoint feedback evidence.");

  await resolveExpectedLearnerFromCookie(owner);
  await requireSimulationAssistanceAllowed(problemId);
  const verification = await verifyPersistedReasoningCheckpointObservation(
    problemId,
    observation,
    summary,
  );
  if (!verification.valid)
    throw new Error("Invalid checkpoint feedback evidence.");
  const feedback = getIncorrectCheckpointFeedback(
    observation.checkpointId,
    observation.selectedOptionId,
  );
  if (!feedback) throw new Error("Checkpoint feedback is unavailable.");
  return feedback;
}

export async function readCheckpointFeedback(
  problemId: unknown,
  observation: unknown,
  summary: unknown,
  owner: LocalLearnerOwner,
): Promise<Readonly<{ correction: string; example?: string }>> {
  const { correction, exercise } = await requireIncorrectCheckpointFeedback(
    problemId,
    observation,
    summary,
    owner,
  );
  return exercise
    ? { correction, example: exercise.statement }
    : { correction };
}

export async function revealCheckpointReinforcementSolution(
  problemId: unknown,
  observation: unknown,
  summary: unknown,
  owner: LocalLearnerOwner,
): Promise<string> {
  const { exercise } = await requireIncorrectCheckpointFeedback(
    problemId,
    observation,
    summary,
    owner,
  );
  if (!exercise) throw new Error("Checkpoint exercise is unavailable.");
  return exercise.solution;
}

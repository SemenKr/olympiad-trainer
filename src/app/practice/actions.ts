"use server";

import {
  SELECTED_PRACTICE_VERSION,
  validateCorePracticePlan,
} from "../../modules/practice/application/completed-practice-episode";
import { isMathBatchAProblem } from "../../modules/practice/application/math-batch-a-packs";
import { mathBatchARehearsalEnabled } from "../../modules/practice/server/math-batch-a-admission";
import { requireSimulationAssistanceAllowed } from "../../modules/simulation/server/assistance-guard";

import type {
  RevealedPracticeHint,
  RevealedPracticeSolution,
  RevealedReasoningCheckpoint,
} from "../../modules/practice/application/practice-problem-presentation";
import type { PracticeSummary } from "../../modules/practice/application/practice-state";
import type {
  ReasoningCheckpointInterpretation,
  ReasoningCheckpointVerification,
} from "../../modules/practice/application/reasoning-checkpoint";
import {
  checkNonnegativeIntegerAnswer,
  type NumericAnswerResult,
} from "../../modules/practice/domain/numeric-answer";
import { checkMultipleChoiceSetAnswer } from "../../modules/practice/domain/multiple-choice-set-answer";
import {
  getProblemDefinition,
  getLearnerSafePracticeProblem,
  getRevealedReasoningCheckpoint,
  getRevealedPracticeHint,
  getRevealedPracticeSolution,
  assessReasoningCheckpointOption,
  type ProblemDefinition,
} from "../../modules/practice/server/problem-catalog";
import { getReasoningCheckpointInterpretation } from "../../modules/practice/server/reasoning-checkpoint-interpretation";

import {
  readBoundCoursePracticePlan,
  recordSelectedPracticeActivity,
} from "../../modules/practice/server/learner-progress-persistence";
import { resolveLearnerFromCookie } from "../../modules/practice/server/learner-identity";

async function requirePracticeContentAccess(
  problemId: string,
  sessionId: unknown,
) {
  const { subject } = getProblemDefinition(problemId);
  if (subject === "mathematics") {
    if (isMathBatchAProblem(problemId) && !mathBatchARehearsalEnabled())
      throw new Error("Mathematics rehearsal is unavailable.");
    if (sessionId === undefined) return;
  }
  const learner = await resolveLearnerFromCookie();
  const plan = await readBoundCoursePracticePlan(learner, sessionId, subject);
  if (!plan.problemIds.includes(problemId))
    throw new Error("Problem is outside this Practice session.");
  return plan.version === SELECTED_PRACTICE_VERSION ? learner : undefined;
}

function requireIdentifier(value: unknown, fieldName: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Invalid ${fieldName}.`);
  }

  return value;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireReasoningSummary(value: unknown): PracticeSummary {
  if (
    !record(value) ||
    value.outcome !== "eventually-correct" ||
    !Number.isSafeInteger(value.validSubmissionCount) ||
    typeof value.validSubmissionCount !== "number" ||
    value.validSubmissionCount < 1 ||
    !Array.isArray(value.hintExposures) ||
    !(value.solutionExposure === null || record(value.solutionExposure))
  ) {
    throw new Error("Invalid reasoning checkpoint context.");
  }
  return value as PracticeSummary;
}

// Reader only. New core starts still use the fixed plan.
export async function readSavedCorePracticeProblems(
  value: unknown,
  sessionId?: unknown,
) {
  const plan = validateCorePracticePlan(value);
  if (!plan || plan.version === 1)
    throw new Error("Invalid saved Practice plan.");
  if ("subject" in plan) {
    const bound = await readBoundCoursePracticePlan(
      await resolveLearnerFromCookie(),
      sessionId,
      plan.subject,
    );
    if (JSON.stringify(plan) !== JSON.stringify(bound))
      throw new Error("Invalid saved Practice plan.");
  }
  return plan.problemIds.map((id) => {
    const problem = getLearnerSafePracticeProblem(id);
    return plan.version === SELECTED_PRACTICE_VERSION
      ? { ...problem, reasoningCheckpoint: undefined }
      : problem;
  });
}

export async function submitPracticeAnswer(
  problemId: unknown,
  rawAnswer: unknown,
  sessionId?: unknown,
  restoredSolution?: unknown,
): Promise<NumericAnswerResult> {
  await requireSimulationAssistanceAllowed(problemId);
  const problem = getProblemDefinition(
    requireIdentifier(problemId, "practice problem ID"),
  );

  const selected = await requirePracticeContentAccess(problem.id, sessionId);
  const result = assessPracticeAnswer(problem, rawAnswer);
  if (selected && result.status !== "invalid")
    await recordSelectedPracticeActivity(selected, sessionId, problem.id, {
      kind: "submission",
      outcome: result.status,
      restoredSolution: restoredSolution === true,
    });
  return result;
}

function assessPracticeAnswer(
  problem: ProblemDefinition,
  rawAnswer: unknown,
): NumericAnswerResult {
  if (problem.assessment.kind === "multiple-choice-set")
    return checkMultipleChoiceSetAnswer(
      rawAnswer,
      problem.assessment.options.map((option) => option.id),
      problem.assessment.expectedOptionIds,
    );
  return typeof rawAnswer === "string"
    ? checkNonnegativeIntegerAnswer(
        rawAnswer,
        problem.assessment.expectedAnswer,
      )
    : { status: "invalid" };
}

export async function revealPracticeHint(
  problemId: unknown,
  hintId: unknown,
  sessionId?: unknown,
): Promise<RevealedPracticeHint> {
  await requireSimulationAssistanceAllowed(problemId);
  const id = requireIdentifier(problemId, "practice problem ID");
  const selected = await requirePracticeContentAccess(id, sessionId);
  const hint = getRevealedPracticeHint(
    id,
    requireIdentifier(hintId, "hint ID"),
  );
  if (selected)
    await recordSelectedPracticeActivity(selected, sessionId, id, {
      kind: "hint",
      position:
        getProblemDefinition(id).hints.findIndex(
          (item) => item.id === hint.hintId,
        ) + 1,
    });
  return hint;
}

export async function revealPracticeSolution(
  problemId: unknown,
  solutionId: unknown,
  sessionId?: unknown,
): Promise<RevealedPracticeSolution> {
  await requireSimulationAssistanceAllowed(problemId);
  const id = requireIdentifier(problemId, "practice problem ID");
  const selected = await requirePracticeContentAccess(id, sessionId);
  const solution = getRevealedPracticeSolution(
    id,
    requireIdentifier(solutionId, "solution ID"),
  );
  if (selected)
    await recordSelectedPracticeActivity(selected, sessionId, id, {
      kind: "solution",
    });
  return solution;
}

export async function revealPracticeSolutionAfterSuccess(
  problemId: unknown,
  solutionId: unknown,
  acceptedAnswer: unknown,
  sessionId?: unknown,
): Promise<RevealedPracticeSolution> {
  await requireSimulationAssistanceAllowed(problemId);
  const id = requireIdentifier(problemId, "practice problem ID");
  const problem = getProblemDefinition(id);
  const selected = await requirePracticeContentAccess(id, sessionId);
  if (typeof acceptedAnswer !== "string")
    throw new Error("A correct answer is required for this explanation.");
  const answer: unknown =
    problem.assessment.kind === "multiple-choice-set"
      ? JSON.parse(acceptedAnswer)
      : acceptedAnswer;
  if (assessPracticeAnswer(problem, answer).status !== "correct")
    throw new Error("A correct answer is required for this explanation.");
  if (selected)
    await recordSelectedPracticeActivity(selected, sessionId, id, {
      kind: "explanation",
    });
  return getRevealedPracticeSolution(
    id,
    requireIdentifier(solutionId, "solution ID"),
  );
}

export async function revealReasoningCheckpoint(
  problemId: unknown,
  checkpointId: unknown,
): Promise<RevealedReasoningCheckpoint> {
  await requireSimulationAssistanceAllowed(problemId);
  return getRevealedReasoningCheckpoint(
    requireIdentifier(problemId, "practice problem ID"),
    requireIdentifier(checkpointId, "reasoning checkpoint ID"),
  );
}

export async function submitReasoningCheckpointOption(
  problemId: unknown,
  checkpointId: unknown,
  selectedOptionId: unknown,
  summary: unknown,
): Promise<{
  outcome: "correct" | "incorrect";
  interpretation: ReasoningCheckpointInterpretation;
}> {
  await requireSimulationAssistanceAllowed(problemId);
  const context = requireReasoningSummary(summary);
  const assessed = assessReasoningCheckpointOption(
    requireIdentifier(problemId, "practice problem ID"),
    requireIdentifier(checkpointId, "reasoning checkpoint ID"),
    requireIdentifier(selectedOptionId, "reasoning option ID"),
  );
  return {
    ...assessed,
    interpretation: getReasoningCheckpointInterpretation(
      context,
      assessed.outcome,
      requireIdentifier(problemId, "practice problem ID"),
    ),
  };
}

export async function verifyPersistedReasoningCheckpointObservation(
  problemId: unknown,
  observation: unknown,
  summary: unknown,
): Promise<ReasoningCheckpointVerification> {
  if (
    !record(observation) ||
    typeof observation.checkpointId !== "string" ||
    typeof observation.selectedOptionId !== "string" ||
    (observation.outcome !== "correct" && observation.outcome !== "incorrect")
  )
    return { valid: false };

  try {
    const context = requireReasoningSummary(summary);
    const assessed = assessReasoningCheckpointOption(
      requireIdentifier(problemId, "practice problem ID"),
      observation.checkpointId,
      observation.selectedOptionId,
    );
    if (assessed.outcome !== observation.outcome) return { valid: false };
    return {
      valid: true,
      interpretation: getReasoningCheckpointInterpretation(
        context,
        assessed.outcome,
        requireIdentifier(problemId, "practice problem ID"),
      ),
    };
  } catch {
    return { valid: false };
  }
}

export async function verifyPersistedGuaranteeEvidenceFacts(
  facts: unknown,
): Promise<boolean> {
  if (!Array.isArray(facts) || facts.length > 7) return false;

  let valid = true;
  for (const fact of facts) {
    if (
      !record(fact) ||
      (fact.problemId !== "guaranteed-sock-pair" &&
        fact.problemId !== "parrots-guaranteed-colors") ||
      !record(fact.observation) ||
      typeof fact.observation.checkpointId !== "string" ||
      typeof fact.observation.selectedOptionId !== "string" ||
      (fact.observation.outcome !== "correct" &&
        fact.observation.outcome !== "incorrect")
    ) {
      valid = false;
      continue;
    }
    try {
      const assessed = assessReasoningCheckpointOption(
        fact.problemId,
        fact.observation.checkpointId,
        fact.observation.selectedOptionId,
      );
      if (assessed.outcome !== fact.observation.outcome) valid = false;
    } catch {
      valid = false;
    }
  }
  return valid;
}

export async function verifyPersistedPracticeProgressEvidenceFacts(
  facts: unknown,
): Promise<boolean> {
  if (!Array.isArray(facts) || facts.length > 17) return false;
  let valid = true;
  for (const fact of facts) {
    if (
      !record(fact) ||
      (fact.problemId !== "guaranteed-sock-pair" &&
        fact.problemId !== "table-impossible-sums" &&
        fact.problemId !== "brothers-ages-products" &&
        fact.problemId !== "parrots-guaranteed-colors" &&
        fact.problemId !== "pages-without-digit-one") ||
      !record(fact.observation) ||
      typeof fact.observation.checkpointId !== "string" ||
      typeof fact.observation.selectedOptionId !== "string" ||
      (fact.observation.outcome !== "correct" &&
        fact.observation.outcome !== "incorrect")
    ) {
      valid = false;
      continue;
    }
    try {
      const assessed = assessReasoningCheckpointOption(
        fact.problemId,
        fact.observation.checkpointId,
        fact.observation.selectedOptionId,
      );
      if (assessed.outcome !== fact.observation.outcome) valid = false;
    } catch {
      valid = false;
    }
  }
  return valid;
}

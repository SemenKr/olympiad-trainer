import { FINISH_PROTOCOL } from "./finish-protocol";
import "server-only";

import {
  composeCoursePracticePlan,
  INFORMATICS_TRANSFERS,
  unassistedSuccess,
} from "../application/russian-practice-planner";
import {
  isCoursePlanVersion,
  isCoursePracticeSubject,
  practiceCourseContent,
  type CoursePracticeSubject,
  type CoursePracticePlan,
  type PracticeSubject,
} from "../domain/practice-course";

import { readAdaptiveEpisodeObservations } from "../application/adaptive-episode-observations";
import { composeAdaptiveCorePlan } from "../application/adaptive-core-planner";
import { adaptiveCoreAdmissionEnabled } from "./adaptive-core-admission";
import { isMathBatchAPack } from "../application/math-batch-a-packs";
import { mathBatchARehearsalEnabled } from "./math-batch-a-admission";
import {
  expandedCoursePracticeEnabled,
  informaticsLearningQualityEnabled,
} from "./russian-practice-admission";
import {
  supervisedCourseAdmissionEnabled,
  supervisedCoursePlan,
} from "./supervised-course-admission";
import { isEligibleReviewSource } from "../application/review";
import { randomUUID, createHash } from "node:crypto";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  packById,
  packIdFromCompletedProblemIds,
  validateCompletedEpisode,
  validatePackEpisodeStructure,
  validateCorePracticePlan,
  type CompletedPracticeEpisodeFacts,
  SELECTED_PRACTICE_VERSION,
  type SelectedPracticePlan,
  type CompletedPracticeEpisodeMode,
  type PackId,
} from "../application/completed-practice-episode";
import {
  getAdaptiveRecommendation,
  isAdaptiveTargetId,
  type AdaptiveRecommendationResult,
} from "../application/adaptive-recommendation";
import {
  deriveEnumerationProgressInterpretation,
  emptyEnumerationProgressEvidence,
  enumerationFacts,
  validateEnumerationProgressEvidence,
  type EnumerationEvidenceContribution,
  type EnumerationEvidenceFact,
  type EnumerationProgressEvidence,
} from "../application/enumeration-progress-evidence";
import {
  deriveGuaranteeProgressInterpretation,
  emptyGuaranteeProgressEvidence,
  guaranteeFacts,
  validateGuaranteeProgressEvidence,
  type GuaranteeEvidenceContribution,
  type GuaranteeEvidenceFact,
} from "../application/guarantee-progress-evidence";
import {
  deriveImpossibilityProgressInterpretation,
  emptyImpossibilityProgressEvidence,
  impossibilityFacts,
  validateImpossibilityProgressEvidence,
  type ImpossibilityEvidenceContribution,
  type ImpossibilityEvidenceFact,
  type ImpossibilityProgressEvidence,
} from "../application/impossibility-progress-evidence";
import {
  appendPracticeProgressEvidence,
  progressEvidenceBuckets,
  validatePracticeProgressEvidence,
  type PracticeProgressContribution,
} from "../application/practice-progress-evidence";
import type { LearnerProgressInterpretation } from "../application/reasoning-checkpoint";
import {
  calculatePracticeJourneyFinish,
  calculatePracticeTaskAwards,
  PRACTICE_XP_PER_PROBLEM,
  type PracticeJourneyFinish,
} from "../application/practice-journey";
import {
  assessReasoningCheckpointOption,
  getProblemDefinition,
} from "./problem-catalog";
import {
  withAuthenticatedLearner,
  type AuthenticatedLearner,
} from "./learner-auth";
import {
  learners,
  practiceCompletedEpisodes,
  practiceFinishReceipts,
  practiceSelectedReceipts,
  practiceJourneyAwards,
  practiceReviewAssignments,
  practiceAdaptiveTargetUsage,
  practiceRussianPlans,
} from "./progress-schema";

import { selectedPracticePlan } from "./task-catalog";

const NO_LOCAL_EVIDENCE = "no-browser-progress-evidence-v1";
const SESSION_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const episodeSubject = sql`coalesce(${practiceCompletedEpisodes.subject}, 'mathematics')`;
const receiptSubject = sql`coalesce(${practiceFinishReceipts.subject}, 'mathematics')`;
const mathReceipt = sql`${receiptSubject} = 'mathematics'`;

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function facts(
  guarantee: NonNullable<ReturnType<typeof validateGuaranteeProgressEvidence>>,
  impossibility: ImpossibilityProgressEvidence,
  enumeration: EnumerationProgressEvidence,
): readonly (
  GuaranteeEvidenceFact | ImpossibilityEvidenceFact | EnumerationEvidenceFact
)[] {
  return [
    ...guaranteeFacts(guarantee),
    ...impossibilityFacts(impossibility),
    ...enumerationFacts(enumeration),
  ].filter(
    (
      fact,
    ): fact is
      | GuaranteeEvidenceFact
      | ImpossibilityEvidenceFact
      | EnumerationEvidenceFact => fact !== null,
  );
}

function canonicalFactsAreValid(
  values: readonly (
    GuaranteeEvidenceFact | ImpossibilityEvidenceFact | EnumerationEvidenceFact
  )[],
) {
  return values.every((fact) => {
    try {
      return (
        assessReasoningCheckpointOption(
          fact.problemId,
          fact.observation.checkpointId,
          fact.observation.selectedOptionId,
        ).outcome === fact.observation.outcome
      );
    } catch {
      return false;
    }
  });
}

function validatedBuckets(
  guaranteeValue: unknown,
  impossibilityValue: unknown,
  enumerationValue: unknown,
) {
  const guarantee = validateGuaranteeProgressEvidence(guaranteeValue);
  const impossibility =
    validateImpossibilityProgressEvidence(impossibilityValue);
  const enumeration = validateEnumerationProgressEvidence(enumerationValue);
  if (
    !guarantee ||
    !impossibility ||
    !enumeration ||
    !canonicalFactsAreValid(facts(guarantee, impossibility, enumeration))
  )
    throw new Error("Progress evidence could not be verified.");
  return { guarantee, impossibility, enumeration };
}

export async function importLegacyProgress(
  context: AuthenticatedLearner,
  raw: unknown,
): Promise<void> {
  const learnerId = context.learnerId;

  if (!(raw === null || (typeof raw === "string" && raw.length <= 32768)))
    throw new Error("Invalid legacy Progress data.");
  const originalHash = hash(raw ?? NO_LOCAL_EVIDENCE);
  const parsed: unknown = raw === null ? null : JSON.parse(raw);
  const evidence =
    raw === null ? null : validatePracticeProgressEvidence(parsed);
  if (raw !== null && !evidence)
    throw new Error("Invalid legacy Progress data.");
  const incoming = evidence
    ? progressEvidenceBuckets(evidence)
    : {
        guarantee: emptyGuaranteeProgressEvidence(),
        impossibility: emptyImpossibilityProgressEvidence(),
        enumeration: emptyEnumerationProgressEvidence(),
      };
  const buckets = validatedBuckets(
    incoming.guarantee,
    incoming.impossibility,
    incoming.enumeration,
  );

  await withAuthenticatedLearner(context, async (tx, row) => {
    if (!row) throw new Error("Learner identity is unavailable.");
    if (row.legacyImportHash !== null) {
      if (raw === null || row.legacyImportHash === originalHash) return;
      throw new Error("Legacy Progress data changed after import.");
    }
    const targets = facts(
      buckets.guarantee,
      buckets.impossibility,
      buckets.enumeration,
    )
      .map((fact) => fact.problemId)
      .filter(isAdaptiveTargetId);
    for (const problemId of new Set(targets))
      await tx
        .insert(practiceAdaptiveTargetUsage)
        .values({ learnerId, problemId })
        .onConflictDoNothing();
    await tx
      .update(learners)
      .set({
        guaranteeEvidence: buckets.guarantee,
        impossibilityEvidence: buckets.impossibility,
        enumerationEvidence: buckets.enumeration,
        legacyImportHash: originalHash,
        updatedAt: new Date(),
      })
      .where(eq(learners.id, learnerId));
  });
}

function validateContribution(
  value: unknown,
): PracticeProgressContribution | null {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return null;
  const candidate = value as Record<string, unknown>;
  if (
    Object.keys(candidate).length !== 2 ||
    !Object.hasOwn(candidate, "bucket") ||
    !Object.hasOwn(candidate, "value")
  )
    return null;
  if (
    candidate.bucket !== "guarantee" &&
    candidate.bucket !== "impossibility" &&
    candidate.bucket !== "enumeration"
  )
    return null;
  const base =
    candidate.bucket === "guarantee"
      ? emptyGuaranteeProgressEvidence()
      : emptyImpossibilityProgressEvidence();
  const entry = candidate.value;
  if (typeof entry !== "object" || entry === null || Array.isArray(entry))
    return null;
  const typed = entry as Record<string, unknown>;
  if (
    Object.keys(typed).length !== 4 ||
    !Object.hasOwn(typed, "problemId") ||
    !Object.hasOwn(typed, "observation") ||
    !Object.hasOwn(typed, "hintLevelsExposedBeforeCheckpoint") ||
    !Object.hasOwn(typed, "solutionExposedBeforeCheckpoint")
  )
    return null;
  const fact = { sequence: 1, ...typed };
  const snapshot = {
    ...base,
    nextSequence: 2,
    latestCorrectWithoutHints: null,
    latestCorrectWithHints: null,
    latestIncorrect: null,
  };
  const observation = typed.observation;
  if (
    typeof observation !== "object" ||
    observation === null ||
    Array.isArray(observation)
  )
    return null;
  const outcome = (observation as Record<string, unknown>).outcome;
  const hints = typed.hintLevelsExposedBeforeCheckpoint;
  if (
    !Array.isArray(hints) ||
    Array.from(hints.keys()).some((index) => !Object.hasOwn(hints, index))
  )
    return null;
  const slot =
    outcome === "incorrect"
      ? "latestIncorrect"
      : hints.length === 0
        ? "latestCorrectWithoutHints"
        : "latestCorrectWithHints";
  if (candidate.bucket === "enumeration") {
    const checked = validateEnumerationProgressEvidence({
      ...emptyEnumerationProgressEvidence(),
      nextSequence: 2,
      [slot]: fact,
    });
    const verified = checked?.[slot];
    if (!verified || !canonicalFactsAreValid([verified])) return null;
    return {
      bucket: "enumeration",
      value: {
        problemId: verified.problemId,
        observation: { ...verified.observation },
        hintLevelsExposedBeforeCheckpoint: [
          ...verified.hintLevelsExposedBeforeCheckpoint,
        ],
        solutionExposedBeforeCheckpoint: false,
      } as EnumerationEvidenceContribution,
    };
  }
  const checked =
    candidate.bucket === "guarantee"
      ? validateGuaranteeProgressEvidence(
          typed.problemId === "parrots-guaranteed-colors"
            ? {
                version: 2,
                nextSequence: 2,
                sock: {
                  latestCorrectWithoutHints: null,
                  latestCorrectWithHints: null,
                  latestIncorrect: null,
                },
                parrots: {
                  latestCorrectWithoutHints: null,
                  latestCorrectWithHints: null,
                  latestIncorrect: null,
                  [slot]: fact,
                },
                sockBasisForParrotsWithoutHints: null,
              }
            : { ...snapshot, [slot]: fact },
        )
      : validateImpossibilityProgressEvidence(
          typed.problemId === "brothers-ages-products"
            ? {
                version: 2,
                nextSequence: 2,
                table: {
                  latestCorrectWithoutHints: null,
                  latestCorrectWithHints: null,
                  latestIncorrect: null,
                },
                brothers: {
                  latestCorrectWithoutHints: null,
                  latestCorrectWithHints: null,
                  latestIncorrect: null,
                  [slot]: fact,
                },
                tableBasisForBrothersWithoutHints: null,
              }
            : { ...snapshot, [slot]: fact },
        );
  if (
    !checked ||
    !canonicalFactsAreValid(
      facts(
        candidate.bucket === "guarantee"
          ? (checked as NonNullable<
              ReturnType<typeof validateGuaranteeProgressEvidence>
            >)
          : emptyGuaranteeProgressEvidence(),
        candidate.bucket === "impossibility"
          ? (checked as ImpossibilityProgressEvidence)
          : emptyImpossibilityProgressEvidence(),
        emptyEnumerationProgressEvidence(),
      ),
    )
  )
    return null;
  const verified =
    checked.version === 2
      ? "parrots" in checked
        ? checked.parrots[slot]
        : checked.brothers[slot]
      : checked[slot];
  if (!verified) return null;
  const normalized = {
    problemId: verified.problemId,
    observation: {
      checkpointId: verified.observation.checkpointId,
      selectedOptionId: verified.observation.selectedOptionId,
      outcome: verified.observation.outcome,
      validSubmissionCountAtSubmit:
        verified.observation.validSubmissionCountAtSubmit,
    },
    hintLevelsExposedBeforeCheckpoint: [
      ...verified.hintLevelsExposedBeforeCheckpoint,
    ],
    solutionExposedBeforeCheckpoint: false as const,
  };
  return candidate.bucket === "guarantee"
    ? {
        bucket: "guarantee",
        value: normalized as GuaranteeEvidenceContribution,
      }
    : {
        bucket: "impossibility",
        value: normalized as ImpossibilityEvidenceContribution,
      };
}

type LegacyAdaptiveFinishFacts = Readonly<{
  problemId:
    | "brothers-ages-products"
    | "parrots-guaranteed-colors"
    | "pages-without-digit-one";
  attempted: boolean;
  solutionExposed: boolean;
}>;

type LegacyBrothersFinishFacts = Omit<LegacyAdaptiveFinishFacts, "problemId">;

function validAdaptiveFinishFacts(
  value: unknown,
): value is LegacyAdaptiveFinishFacts | LegacyBrothersFinishFacts {
  const candidate = value as LegacyAdaptiveFinishFacts;
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.keys(value).length === 2 || Object.keys(value).length === 3) &&
    (Object.keys(value).length === 2 ||
      (Object.hasOwn(value, "problemId") &&
        (candidate.problemId === "brothers-ages-products" ||
          candidate.problemId === "parrots-guaranteed-colors" ||
          candidate.problemId === "pages-without-digit-one"))) &&
    Object.hasOwn(value, "attempted") &&
    Object.hasOwn(value, "solutionExposed") &&
    typeof candidate.attempted === "boolean" &&
    typeof candidate.solutionExposed === "boolean" &&
    (!candidate.solutionExposed || candidate.attempted)
  );
}

export async function persistFinishContributions(
  context: AuthenticatedLearner,
  sessionId: unknown,
  input: unknown,
  adaptiveFacts?: unknown,
  episode?: unknown,
  requestVersion?: unknown,
): Promise<PracticeJourneyFinish | null> {
  const learnerId = context.learnerId;
  const selectedFinish = requestVersion === SELECTED_PRACTICE_VERSION;
  if (
    requestVersion !== undefined &&
    requestVersion !== 2 &&
    !selectedFinish &&
    !isCoursePlanVersion(requestVersion)
  )
    throw new Error("Invalid Finish version.");
  const ordinarySubject =
    requestVersion === 5
      ? "literature"
      : requestVersion === 4
        ? "informatics"
        : requestVersion === 3
          ? "russian"
          : "mathematics";
  const courseFinish = ordinarySubject !== "mathematics";
  const boundFinish = courseFinish || selectedFinish;
  const modern = requestVersion === 2 || boundFinish;
  let subject: PracticeSubject = ordinarySubject;
  if (modern && (adaptiveFacts !== undefined || episode === undefined))
    throw new Error("Invalid versioned Finish.");
  if (
    typeof sessionId !== "string" ||
    !SESSION_ID.test(sessionId) ||
    !Array.isArray(input) ||
    input.length > 5 ||
    Array.from(input.keys()).some((index) => !Object.hasOwn(input, index))
  )
    throw new Error("Invalid Practice contribution.");
  if (adaptiveFacts !== undefined && !validAdaptiveFinishFacts(adaptiveFacts))
    throw new Error("Invalid adaptive Finish facts.");
  let adaptiveProblemId =
    adaptiveFacts === undefined
      ? null
      : "problemId" in (adaptiveFacts as LegacyAdaptiveFinishFacts)
        ? (adaptiveFacts as LegacyAdaptiveFinishFacts).problemId
        : "brothers-ages-products";
  let adaptiveCore = false;
  if (modern) {
    const candidate = episode as { mode?: unknown; facts?: unknown };
    const checked =
      candidate && validateCompletedEpisode(candidate.mode, candidate.facts);
    if (!checked) throw new Error("Invalid completed Practice episode.");
    const selected =
      checked.version === 2 &&
      checked.plan.version === SELECTED_PRACTICE_VERSION;
    if (selected) subject = episodeCourse(checked);
    if (
      selected !== selectedFinish ||
      subject !== episodeCourse(checked) ||
      (boundFinish && input.length !== 0)
    )
      throw new Error("Invalid course Finish.");
    adaptiveCore = checked.version === 2 && checked.plan.version === 2;
    if (candidate.mode === "transfer" || candidate.mode === "exploration") {
      const target = checked.problems[0].problemId;
      if (!isAdaptiveTargetId(target))
        throw new Error("Unknown adaptive target.");
      adaptiveProblemId = target;
    }
  }
  if (
    !modern &&
    adaptiveProblemId === "pages-without-digit-one" &&
    (episode === undefined ||
      !(adaptiveFacts as LegacyAdaptiveFinishFacts).attempted)
  )
    throw new Error("Enumeration Finish requires completed attempt facts.");
  if (!adaptiveCore && input.length > 2)
    throw new Error("Invalid Practice contribution.");
  const contributions = input.map(validateContribution);
  if (contributions.some((value) => value === null))
    throw new Error("Invalid Practice contribution.");
  const values = contributions as PracticeProgressContribution[];
  const contributionKeys = values.map((value) =>
    adaptiveCore ? value.value.problemId : value.bucket,
  );
  if (new Set(contributionKeys).size !== values.length)
    throw new Error("Duplicate Practice contribution.");
  if (
    adaptiveProblemId === null &&
    !adaptiveCore &&
    values.some(
      (value) =>
        value.value.problemId === "brothers-ages-products" ||
        value.value.problemId === "parrots-guaranteed-colors" ||
        value.value.problemId === "pages-without-digit-one",
    )
  )
    throw new Error("Adaptive Finish facts are required.");
  if (
    adaptiveProblemId !== null &&
    values.some((value) => value.value.problemId !== adaptiveProblemId)
  )
    throw new Error("Unexpected adaptive contribution.");
  if (
    adaptiveFacts !== undefined &&
    values.length > 0 &&
    (!(adaptiveFacts as LegacyAdaptiveFinishFacts).attempted ||
      (adaptiveFacts as LegacyAdaptiveFinishFacts).solutionExposed)
  )
    throw new Error("Adaptive contribution conflicts with Finish facts.");
  let ordered = ["guarantee", "impossibility", "enumeration"].flatMap(
    (bucket) => values.filter((value) => value.bucket === bucket),
  );
  let completedEpisode: null | Readonly<{
    mode: CompletedPracticeEpisodeMode;
    facts: CompletedPracticeEpisodeFacts;
  }> = null;
  if (episode !== undefined) {
    if (
      typeof episode !== "object" ||
      episode === null ||
      Array.isArray(episode) ||
      Object.keys(episode).length !== 2 ||
      !Object.hasOwn(episode, "mode") ||
      !Object.hasOwn(episode, "facts")
    )
      throw new Error("Invalid completed Practice episode.");
    const candidate = episode as { mode?: unknown; facts?: unknown };
    const checked = validateCompletedEpisode(candidate.mode, candidate.facts);
    if (
      !checked ||
      (!modern &&
        (episodeCourse(checked) !== "mathematics" ||
          (checked.version === 2 &&
            checked.plan.version === SELECTED_PRACTICE_VERSION))) ||
      (candidate.mode === "transfer" || candidate.mode === "exploration") !==
        (adaptiveProblemId !== null) ||
      ((candidate.mode === "pack" || candidate.mode === "review") &&
        ordered.length !== 0) ||
      ((candidate.mode === "transfer" || candidate.mode === "exploration") &&
        candidate.mode !==
          (adaptiveProblemId === "pages-without-digit-one"
            ? "exploration"
            : "transfer")) ||
      ((candidate.mode === "transfer" || candidate.mode === "exploration") &&
        (checked.problems[0].problemId !== adaptiveProblemId ||
          (!modern &&
            ((adaptiveProblemId === "pages-without-digit-one" ||
              checked.problems[0].validSubmissionCount > 0) !==
              (adaptiveFacts as LegacyAdaptiveFinishFacts).attempted ||
              checked.problems[0].solutionExposed !==
                (adaptiveFacts as LegacyAdaptiveFinishFacts).solutionExposed))))
    )
      throw new Error("Invalid completed Practice episode.");
    if (
      checked.version === 2 &&
      (!modern ||
        ordered.some(
          (item) =>
            !checked.problems.some(
              (fact) => fact.problemId === item.value.problemId,
            ),
        ))
    )
      throw new Error("Core evidence must belong to an opened problem.");
    if (adaptiveCore) {
      // The order of submissions within a bucket is part of the v2 hash.
      ordered = ["guarantee", "impossibility", "enumeration"].flatMap(
        (bucket) =>
          checked.problems.flatMap((fact) =>
            values.filter(
              (value) =>
                value.bucket === bucket &&
                value.value.problemId === fact.problemId,
            ),
          ),
      );
    }
    for (const fact of checked.problems) {
      const contribution = ordered.find(
        (item) => item.value.problemId === fact.problemId,
      );
      if (
        checked.version === 2 &&
        contribution &&
        (contribution.value.observation.validSubmissionCountAtSubmit >
          fact.validSubmissionCount ||
          !contribution.value.hintLevelsExposedBeforeCheckpoint.every(
            (level, index) => fact.hintLevelsExposed[index] === level,
          ))
      )
        throw new Error("Core contribution conflicts with problem facts.");
      const checkpoint = contribution?.value.observation ?? null;
      if (
        JSON.stringify(fact.checkpoint) !==
        JSON.stringify(
          checkpoint && {
            checkpointId: checkpoint.checkpointId,
            outcome: checkpoint.outcome,
          },
        )
      )
        throw new Error("Completed checkpoint conflicts with Finish evidence.");
    }
    completedEpisode = {
      mode: candidate.mode as CompletedPracticeEpisodeMode,
      facts: checked,
    };
  }
  const completedPackId =
    completedEpisode?.mode === "pack"
      ? packIdFromCompletedProblemIds(
          completedEpisode.facts.problems.map((problem) => problem.problemId),
        )
      : null;
  if (completedEpisode?.mode === "pack" && !completedPackId)
    throw new Error("Completed Pack identity could not be verified.");

  const contributionHash = hash(
    JSON.stringify(
      modern
        ? {
            version: requestVersion,
            contributions: ordered,
            episodeMode: completedEpisode!.mode,
            episodeFacts: completedEpisode!.facts,
          }
        : completedEpisode
          ? {
              contributions: ordered,
              ...(adaptiveFacts === undefined ? {} : { adaptiveFacts }),
              episodeMode: completedEpisode.mode,
              episodeFacts: completedEpisode.facts,
            }
          : adaptiveFacts === undefined
            ? ordered
            : { contributions: ordered, adaptiveFacts },
    ),
  );
  return withAuthenticatedLearner(context, async (tx, learner) => {
    if (!learner || learner.legacyImportHash === null)
      throw new Error("Legacy Progress import is required.");
    const [receipt] = await tx
      .select()
      .from(practiceFinishReceipts)
      .where(
        and(
          eq(practiceFinishReceipts.learnerId, learnerId),
          eq(practiceFinishReceipts.sessionId, sessionId),
        ),
      );
    const selectedReceipt = await findSelectedReceipt(tx, learnerId, sessionId);
    if (receipt || selectedReceipt) {
      if (
        selectedFinish
          ? receipt ||
            selectedReceipt?.contributionHash !== contributionHash ||
            readSelectedEpisode(selectedReceipt.episodeFacts)?.plan.subject !==
              subject
          : selectedReceipt ||
            receipt?.contributionHash !== contributionHash ||
            (receipt.subject ?? "mathematics") !== subject
      )
        throw new Error("Session contribution changed after Finish.");
      const [award] = await tx
        .select({
          earnedXp: practiceJourneyAwards.earnedXp,
          totalXp: practiceJourneyAwards.totalXp,
          newlyReachedMilestone: practiceJourneyAwards.newlyReachedMilestone,
        })
        .from(practiceJourneyAwards)
        .where(
          and(
            eq(practiceJourneyAwards.learnerId, learnerId),
            eq(practiceJourneyAwards.sessionId, sessionId),
          ),
        );
      return award ?? null;
    }
    await tx.execute(
      sql`SELECT set_config('ot.finish_protocol', ${String(FINISH_PROTOCOL)}, true)`,
    );
    if (
      completedPackId &&
      isMathBatchAPack(completedPackId) &&
      !mathBatchARehearsalEnabled()
    )
      throw new Error("Mathematics rehearsal is unavailable.");
    const reservationKey = and(
      eq(practiceRussianPlans.learnerId, learnerId),
      eq(practiceRussianPlans.sessionId, sessionId),
    );
    const [reservation] = await tx
      .select()
      .from(practiceRussianPlans)
      .where(reservationKey);
    const selectedReservation =
      selectedFinish && readSelectedReservation(reservation?.plan);
    const issuedPlan = boundFinish ? readReservedPlan(reservation?.plan) : null;
    if (boundFinish) {
      if (
        issuedPlan?.version !== requestVersion ||
        completedEpisode?.facts.version !== 2 ||
        JSON.stringify(issuedPlan) !==
          JSON.stringify(completedEpisode.facts.plan)
      )
        throw new Error("Issued Practice plan does not match Finish.");
      if (
        selectedFinish &&
        (!selectedReservation ||
          !selectedActivitySupportsFinish(
            selectedReservation.activity,
            completedEpisode.facts.problems[0],
          ))
      )
        throw new Error(
          "Selected Practice facts do not match server activity.",
        );
    } else if (reservation) {
      throw new Error("Practice session is reserved for another course.");
    }
    const [assignment] = await tx
      .select()
      .from(practiceReviewAssignments)
      .where(
        and(
          eq(practiceReviewAssignments.learnerId, learnerId),
          eq(practiceReviewAssignments.sessionId, sessionId),
        ),
      );
    if ((completedEpisode?.mode === "review") !== !!assignment)
      throw new Error("Review assignment does not match Finish.");
    if (assignment) {
      const [source] = await tx
        .select()
        .from(practiceCompletedEpisodes)
        .where(
          and(
            eq(practiceCompletedEpisodes.learnerId, learnerId),
            eq(
              practiceCompletedEpisodes.sessionId,
              assignment.reviewSourceSessionId,
            ),
          ),
        );
      if (!source || !isEligibleReviewSource(source.mode, source.episodeFacts))
        throw new Error("Review source is unavailable.");
    }
    if (!adaptiveCore && !boundFinish) {
      let current = {
        version: 3 as const,
        ...validatedBuckets(
          learner.guaranteeEvidence,
          learner.impossibilityEvidence,
          learner.enumerationEvidence,
        ),
      };
      for (const contribution of ordered) {
        const next = appendPracticeProgressEvidence(current, contribution);
        if (!next || !("guarantee" in next))
          throw new Error("Progress sequence exhausted.");
        current = { version: 3, ...progressEvidenceBuckets(next) };
      }
      await tx
        .update(learners)
        .set({
          guaranteeEvidence: current.guarantee,
          impossibilityEvidence: current.impossibility,
          enumerationEvidence: current.enumeration,
          updatedAt: new Date(),
        })
        .where(eq(learners.id, learnerId));
    }
    let journeyFinish: PracticeJourneyFinish | null = null;
    if (completedEpisode) {
      const priorAwards = await tx
        .select({
          earnedXp: practiceJourneyAwards.earnedXp,
          taskDetails: practiceJourneyAwards.taskDetails,
        })
        .from(practiceJourneyAwards)
        .where(eq(practiceJourneyAwards.learnerId, learnerId));
      const previousTotalXp = priorAwards.reduce(
        (total, award) => total + award.earnedXp,
        0,
      );
      const priorXp = new Map<string, number>();
      for (const { taskDetails } of priorAwards) {
        if (taskDetails?.subject !== subject) continue;
        for (const { problemId, xp } of taskDetails.awards)
          priorXp.set(problemId, (priorXp.get(problemId) ?? 0) + xp);
      }
      for (const { taskDetails } of priorAwards) {
        if (taskDetails?.subject !== subject) continue;
        for (const problemId of taskDetails.legacyCaps)
          priorXp.set(problemId, PRACTICE_XP_PER_PROBLEM);
      }
      // Snapshot confidently attributed old awards before this Finish may prune
      // their source episodes. The snapshot is separate from newly earned XP.
      const hasUnattributedAwards = priorAwards.some(
        ({ earnedXp, taskDetails }) => earnedXp > 0 && taskDetails === null,
      );
      const legacyCaps = hasUnattributedAwards
        ? (await readLegacyTaskXp(tx, learnerId, subject)).filter(
            (id) => priorXp.get(id) !== PRACTICE_XP_PER_PROBLEM,
          )
        : [];
      for (const id of legacyCaps) priorXp.set(id, PRACTICE_XP_PER_PROBLEM);
      const awards = calculatePracticeTaskAwards(
        completedEpisode.facts,
        priorXp,
        selectedReservation && selectedReservation.activity.hints > 0
          ? selectedReservation.plan.problemIds[0]
          : undefined,
      );
      journeyFinish = calculatePracticeJourneyFinish(
        awards.reduce((total, award) => total + award.xp, 0),
        previousTotalXp,
      );
      await tx.insert(practiceJourneyAwards).values({
        learnerId,
        sessionId,
        ...journeyFinish,
        taskDetails: { subject, awards, legacyCaps },
      });
    }
    if (completedEpisode && !selectedFinish) {
      await tx.insert(practiceCompletedEpisodes).values({
        learnerId,
        sessionId,
        ...(courseFinish ? { subject, grade: 5 } : {}),
        mode: completedEpisode.mode,
        episodeFacts: completedEpisode.facts,
        reviewSourceSessionId: assignment?.reviewSourceSessionId ?? null,
      });
      await tx.execute(sql`DELETE FROM practice_completed_episodes
        WHERE learner_id = ${learnerId}
        AND NOT COALESCE((${eligibleReviewSource}), false)
        AND session_id NOT IN (SELECT review_source_session_id FROM practice_review_assignments WHERE learner_id = ${learnerId})
        AND session_id IN (
          SELECT session_id FROM practice_completed_episodes
          WHERE learner_id = ${learnerId}
          AND coalesce(subject, 'mathematics') = ${subject}
          ORDER BY completed_at DESC, session_id DESC OFFSET 50
        )`);
    }
    if (selectedFinish) {
      await tx.insert(practiceSelectedReceipts).values({
        learnerId,
        sessionId,
        contributionHash,
        episodeFacts: completedEpisode!.facts,
      });
    } else {
      await tx.insert(practiceFinishReceipts).values({
        learnerId,
        sessionId,
        contributionHash,
        episodeMode: completedEpisode?.mode ?? null,
        packId: completedPackId,
        ...(courseFinish ? { subject, grade: 5, coursePlan: issuedPlan } : {}),
      });
    }
    if (boundFinish)
      await tx.delete(practiceRussianPlans).where(reservationKey);
    if (adaptiveProblemId)
      await tx
        .insert(practiceAdaptiveTargetUsage)
        .values({
          learnerId,
          problemId: adaptiveProblemId,
          sourceSessionId: sessionId,
        })
        .onConflictDoNothing();
    return journeyFinish;
  });
}

// Persisted syntax and current catalog membership are separate read concerns.
// This does not authorize an unknown Pack for Finish.
function isStoredPackId(value: unknown): value is string {
  return (
    typeof value === "string" && /^pack-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
  );
}

export async function readCompletedPackIds(
  context: AuthenticatedLearner,
): Promise<readonly PackId[]> {
  return withAuthenticatedLearner(context, async (tx) => {
    const learnerId = context.learnerId;
    const rows = await tx
      .select({
        packId: practiceFinishReceipts.packId,
        mode: practiceFinishReceipts.episodeMode,
      })
      .from(practiceFinishReceipts)
      .where(and(eq(practiceFinishReceipts.learnerId, learnerId), mathReceipt));
    const result: PackId[] = [];
    for (const row of rows) {
      if (
        row.mode !== null &&
        !["core", "transfer", "exploration", "pack", "review"].includes(
          row.mode,
        )
      )
        throw new Error("Learning Path Pack receipt could not be verified.");
      if (row.packId === null) continue;
      if (!isStoredPackId(row.packId) || row.mode !== "pack")
        throw new Error("Learning Path Pack receipt could not be verified.");
      const pack = packById(row.packId);
      if (pack && !result.includes(pack.id)) result.push(pack.id);
    }
    return result;
  });
}

export async function readPracticeJourneyTotal(context: AuthenticatedLearner) {
  return withAuthenticatedLearner(context, async (tx) => {
    const learnerId = context.learnerId;
    const rows = await tx
      .select({ earnedXp: practiceJourneyAwards.earnedXp })
      .from(practiceJourneyAwards)
      .where(eq(practiceJourneyAwards.learnerId, learnerId));
    return rows.reduce((total, award) => total + award.earnedXp, 0);
  });
}

export async function readPracticeJourneyFinish(
  context: AuthenticatedLearner,
  sessionId: string,
): Promise<PracticeJourneyFinish | null> {
  return withAuthenticatedLearner(context, async (tx) => {
    const learnerId = context.learnerId;
    const [award] = await tx
      .select({
        earnedXp: practiceJourneyAwards.earnedXp,
        totalXp: practiceJourneyAwards.totalXp,
        newlyReachedMilestone: practiceJourneyAwards.newlyReachedMilestone,
      })
      .from(practiceJourneyAwards)
      .where(
        and(
          eq(practiceJourneyAwards.learnerId, learnerId),
          eq(practiceJourneyAwards.sessionId, sessionId),
        ),
      );
    return award ?? null;
  });
}

export type RecentPracticeEpisode = Readonly<{
  mode: CompletedPracticeEpisodeMode;
  selfSelected?: true;
  completedAt: string;
  problems: readonly Readonly<{
    problemTitle: string;
    outcome: "no-valid-submissions" | "incorrect-only" | "eventually-correct";
    skipped: boolean;
    validSubmissionCount: number;
    hintLevelsExposed: readonly ("focus" | "strategy" | "next-step")[];
    solutionExposed: boolean;
    checkpoint: Readonly<{ outcome: "correct" | "incorrect" }> | null;
  }>[];
}>;

function episodeCourse(facts: CompletedPracticeEpisodeFacts): PracticeSubject {
  return facts.version === 2 && "subject" in facts.plan
    ? facts.plan.subject
    : "mathematics";
}

function toHistoryProblem(
  fact: CompletedPracticeEpisodeFacts["problems"][number],
): RecentPracticeEpisode["problems"][number] {
  const definition = getProblemDefinition(fact.problemId);
  if (
    fact.checkpoint &&
    definition.reasoningCheckpoint?.id !== fact.checkpoint.checkpointId
  )
    throw new Error("Completed Practice history could not be verified.");
  return {
    problemTitle: definition.title,
    outcome: fact.outcome,
    skipped: fact.skipped,
    validSubmissionCount: fact.validSubmissionCount,
    hintLevelsExposed: fact.hintLevelsExposed,
    solutionExposed: fact.solutionExposed,
    checkpoint: fact.checkpoint ? { outcome: fact.checkpoint.outcome } : null,
  };
}

export async function readRecentPracticeEpisodes(
  context: AuthenticatedLearner,
  subject: PracticeSubject = "mathematics",
): Promise<readonly RecentPracticeEpisode[]> {
  return withAuthenticatedLearner(context, async (tx) => {
    const learnerId = context.learnerId;
    const rows = await tx
      .select({
        mode: practiceCompletedEpisodes.mode,
        facts: practiceCompletedEpisodes.episodeFacts,
        completedAt: practiceCompletedEpisodes.completedAt,
        receiptPlan: practiceFinishReceipts.coursePlan,
        receiptPackId: practiceFinishReceipts.packId,
        receiptMode: practiceFinishReceipts.episodeMode,
        grade: practiceCompletedEpisodes.grade,
        subject: practiceCompletedEpisodes.subject,
        receiptGrade: practiceFinishReceipts.grade,
        receiptSubject: practiceFinishReceipts.subject,
      })
      .from(practiceCompletedEpisodes)
      .leftJoin(
        practiceFinishReceipts,
        and(
          eq(
            practiceFinishReceipts.learnerId,
            practiceCompletedEpisodes.learnerId,
          ),
          eq(
            practiceFinishReceipts.sessionId,
            practiceCompletedEpisodes.sessionId,
          ),
        ),
      )
      .where(
        and(
          eq(practiceCompletedEpisodes.learnerId, learnerId),
          sql`${episodeSubject} = ${subject}`,
        ),
      )
      .orderBy(
        desc(practiceCompletedEpisodes.completedAt),
        desc(practiceCompletedEpisodes.sessionId),
      )
      .limit(10);
    const result: RecentPracticeEpisode[] = [];
    for (const row of rows) {
      if (
        !(row.completedAt instanceof Date) ||
        Number.isNaN(row.completedAt.getTime()) ||
        (row.receiptMode !== null && row.receiptMode !== row.mode) ||
        row.grade !== row.receiptGrade ||
        row.subject !== row.receiptSubject ||
        (subject !== "mathematics" &&
          (row.grade !== 5 || row.receiptMode !== "core"))
      )
        throw new Error("Completed Practice history could not be verified.");
      if (row.receiptPackId !== null) {
        if (
          !isStoredPackId(row.receiptPackId) ||
          row.mode !== "pack" ||
          row.receiptMode !== "pack"
        )
          throw new Error("Completed Practice history could not be verified.");
        const facts = validatePackEpisodeStructure(row.facts);
        if (!facts)
          throw new Error("Completed Practice history could not be verified.");
        const knownId = packIdFromCompletedProblemIds(
          facts.problems.map((fact) => fact.problemId),
        );
        const pack = packById(row.receiptPackId);
        if (pack ? knownId !== pack.id : knownId !== null)
          throw new Error("Completed Practice history could not be verified.");
        // Only a same-learner/session receipt with a valid unsupported Pack
        // identity licenses omission. Never infer support from unknown facts.
        if (!pack) continue;
      }
      const checked = validateCompletedEpisode(row.mode, row.facts);
      if (
        !checked ||
        episodeCourse(checked) !== subject ||
        (subject !== "mathematics" &&
          checked.version === 2 &&
          JSON.stringify(checked.plan) !==
            JSON.stringify(validateCorePracticePlan(row.receiptPlan)))
      )
        throw new Error("Completed Practice history could not be verified.");
      const problems = checked.problems.map(toHistoryProblem);
      result.push({
        mode: row.mode,
        completedAt: row.completedAt.toISOString(),
        problems,
      });
    }
    const selected = await readSelectedEpisodes(tx, learnerId, subject, 10);
    return [
      ...result,
      ...selected.map(({ completedAt, problems }) => ({
        mode: "core" as const,
        selfSelected: true as const,
        completedAt: completedAt.toISOString(),
        problems: problems.map(toHistoryProblem),
      })),
    ]
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
      .slice(0, 10);
  });
}

// The learner transaction serializes plan assignment with Finish and identity changes.
type LearnerTransaction = Parameters<
  Parameters<typeof withAuthenticatedLearner>[1]
>[0];

const emptySelectedActivity = {
  valid: 0,
  incorrect: 0,
  hints: 0,
  solution: false,
};

type SelectedActivity = typeof emptySelectedActivity;
type SelectedActivityEvent =
  | {
      kind: "submission";
      outcome: "correct" | "incorrect";
      restoredSolution: boolean;
    }
  | { kind: "hint"; position: number }
  | { kind: "solution" | "explanation" };

function readSelectedReservation(raw: unknown) {
  if (
    raw === null ||
    typeof raw !== "object" ||
    !("plan" in raw) ||
    !("activity" in raw) ||
    typeof raw.activity !== "object" ||
    raw.activity === null
  )
    return null;
  const plan = validateCorePracticePlan(raw.plan);
  const { valid, incorrect, hints, solution } =
    raw.activity as Partial<SelectedActivity>;
  if (
    plan?.version !== SELECTED_PRACTICE_VERSION ||
    typeof valid !== "number" ||
    !Number.isSafeInteger(valid) ||
    valid < 0 ||
    typeof incorrect !== "number" ||
    !Number.isSafeInteger(incorrect) ||
    incorrect < 0 ||
    incorrect > valid ||
    typeof hints !== "number" ||
    !Number.isInteger(hints) ||
    hints < 0 ||
    hints > 3 ||
    typeof solution !== "boolean"
  )
    return null;
  return { plan, activity: { valid, incorrect, hints, solution } };
}

function readReservedPlan(raw: unknown) {
  const plan = validateCorePracticePlan(raw);
  return (
    readSelectedReservation(raw)?.plan ??
    (plan?.version === SELECTED_PRACTICE_VERSION ? null : plan)
  );
}

function selectedActivitySupportsFinish(
  activity: SelectedActivity,
  fact: CompletedPracticeEpisodeFacts["problems"][number],
) {
  return (
    fact.validSubmissionCount <= activity.valid &&
    fact.hintLevelsExposed.length <= activity.hints &&
    (!fact.solutionExposed || activity.solution) &&
    (fact.outcome !== "incorrect-only" ||
      fact.validSubmissionCount <= activity.incorrect) &&
    (fact.outcome !== "eventually-correct" ||
      (activity.valid > activity.incorrect &&
        (!activity.solution || fact.solutionExposed)))
  );
}

export async function recordSelectedPracticeActivity(
  context: AuthenticatedLearner,
  sessionId: unknown,
  problemId: string,
  event: SelectedActivityEvent,
) {
  if (typeof sessionId !== "string" || !SESSION_ID.test(sessionId))
    throw new Error("Invalid Practice session.");
  return withAuthenticatedLearner(context, async (tx) => {
    const key = and(
      eq(practiceRussianPlans.learnerId, context.learnerId),
      eq(practiceRussianPlans.sessionId, sessionId),
    );
    const [row] = await tx
      .select({ plan: practiceRussianPlans.plan })
      .from(practiceRussianPlans)
      .where(key);
    const reservation = readSelectedReservation(row?.plan);
    if (!reservation || reservation.plan.problemIds[0] !== problemId)
      throw new Error("Selected Practice is unavailable.");
    const { activity } = reservation;
    if (event.kind === "explanation") {
      if (activity.valid <= activity.incorrect)
        throw new Error("A correct answer is required for this explanation.");
      return;
    }
    if (event.kind === "submission") {
      // The reveal response can be lost after a committed write. Keep the
      // answer ungraded until the browser has restored the recorded solution.
      if (activity.solution !== event.restoredSolution)
        throw new Error(
          "Restore the recorded solution before checking an answer.",
        );
      activity.valid++;
      if (event.outcome === "incorrect") activity.incorrect++;
    } else if (event.kind === "hint") {
      if (event.position <= activity.hints) return;
      if (
        event.position !== activity.hints + 1 ||
        activity.valid > activity.incorrect
      )
        throw new Error("Selected Practice hint is unavailable.");
      activity.hints = event.position;
    } else {
      if (activity.solution) return;
      if (
        activity.valid === 0 ||
        activity.valid > activity.incorrect ||
        activity.hints !== getProblemDefinition(problemId).hints.length
      )
        throw new Error("Selected Practice solution is unavailable.");
      activity.solution = true;
    }
    await tx.update(practiceRussianPlans).set({ plan: reservation }).where(key);
  });
}

function readSelectedEpisode(value: unknown) {
  const facts = validateCompletedEpisode("core", value);
  if (facts?.version !== 2 || facts.plan.version !== SELECTED_PRACTICE_VERSION)
    return null;
  return { plan: facts.plan, problems: facts.problems };
}

async function findSelectedReceipt(
  tx: LearnerTransaction,
  learnerId: string,
  sessionId: string,
) {
  const [receipt] = await tx
    .select()
    .from(practiceSelectedReceipts)
    .where(
      and(
        eq(practiceSelectedReceipts.learnerId, learnerId),
        eq(practiceSelectedReceipts.sessionId, sessionId),
      ),
    );
  return receipt;
}
const selectedSubject = sql`${practiceSelectedReceipts.episodeFacts}->'plan'->>'subject'`;

async function readLegacyTaskXp(
  tx: LearnerTransaction,
  learnerId: string,
  subject: PracticeSubject,
) {
  const rows = await tx
    .select({
      amount: practiceJourneyAwards.earnedXp,
      mode: practiceCompletedEpisodes.mode,
      episode: practiceCompletedEpisodes.episodeFacts,
      selected: practiceSelectedReceipts.episodeFacts,
    })
    .from(practiceJourneyAwards)
    .leftJoin(
      practiceCompletedEpisodes,
      and(
        eq(
          practiceCompletedEpisodes.learnerId,
          practiceJourneyAwards.learnerId,
        ),
        eq(
          practiceCompletedEpisodes.sessionId,
          practiceJourneyAwards.sessionId,
        ),
      ),
    )
    .leftJoin(
      practiceSelectedReceipts,
      and(
        eq(practiceSelectedReceipts.learnerId, practiceJourneyAwards.learnerId),
        eq(practiceSelectedReceipts.sessionId, practiceJourneyAwards.sessionId),
      ),
    )
    .where(
      and(
        eq(practiceJourneyAwards.learnerId, learnerId),
        sql`${practiceJourneyAwards.taskDetails} IS NULL`,
        sql`${practiceJourneyAwards.earnedXp} > 0`,
        sql`((${practiceSelectedReceipts.episodeFacts}->'plan'->>'subject') = ${subject}
          OR (${practiceCompletedEpisodes.sessionId} IS NOT NULL
            AND coalesce(${practiceCompletedEpisodes.subject}, 'mathematics') = ${subject}))`,
      ),
    );
  const caps = new Set<string>();
  for (const row of rows) {
    if (row.selected && row.episode) continue;
    const facts = row.selected
      ? readSelectedEpisode(row.selected)
      : validateCompletedEpisode(row.mode, row.episode);
    if (!facts) continue;
    const factSubject =
      "version" in facts ? episodeCourse(facts) : facts.plan.subject;
    if (factSubject !== subject) continue;
    const paid = facts.problems.filter(
      (problem) => problem.validSubmissionCount > 0 || problem.solutionExposed,
    );
    if (row.amount !== paid.length * PRACTICE_XP_PER_PROBLEM) continue;
    for (const { problemId } of paid) caps.add(problemId);
  }
  return [...caps].sort();
}

async function readSelectedEpisodes(
  tx: LearnerTransaction,
  learnerId: string,
  subject: PracticeSubject,
  limit?: number,
) {
  const query = tx
    .select({
      facts: practiceSelectedReceipts.episodeFacts,
      completedAt: practiceSelectedReceipts.completedAt,
      sessionId: practiceSelectedReceipts.sessionId,
    })
    .from(practiceSelectedReceipts)
    .where(
      and(
        eq(practiceSelectedReceipts.learnerId, learnerId),
        sql`${selectedSubject} = ${subject}`,
      ),
    )
    .orderBy(
      desc(practiceSelectedReceipts.completedAt),
      desc(practiceSelectedReceipts.sessionId),
    );
  return (await (limit === undefined ? query : query.limit(limit))).map(
    (row) => {
      const facts = readSelectedEpisode(row.facts);
      if (!facts || facts.plan.subject !== subject)
        throw new Error("Selected Practice history could not be verified.");
      return { ...row, problems: facts.problems };
    },
  );
}

export async function readCatalogCompletion(
  context: AuthenticatedLearner,
  subject: PracticeSubject,
) {
  return withAuthenticatedLearner(context, async (tx) => {
    const learnerId = context.learnerId;
    const retained = await tx
      .select({
        facts: practiceCompletedEpisodes.episodeFacts,
        mode: practiceCompletedEpisodes.mode,
      })
      .from(practiceCompletedEpisodes)
      .where(
        and(
          eq(practiceCompletedEpisodes.learnerId, learnerId),
          sql`${episodeSubject} = ${subject}`,
        ),
      );
    const selected = await readSelectedEpisodes(tx, learnerId, subject);
    const solvedIds = new Set<string>();
    const isSolved = (
      fact: CompletedPracticeEpisodeFacts["problems"][number],
    ) =>
      !fact.skipped &&
      !fact.solutionExposed &&
      fact.outcome === "eventually-correct";
    for (const episode of retained) {
      const facts = validateCompletedEpisode(episode.mode, episode.facts);
      if (facts && episodeCourse(facts) === subject)
        for (const fact of facts.problems.filter(isSolved))
          solvedIds.add(fact.problemId);
    }
    for (const { problems } of selected) {
      for (const fact of problems.filter(isSolved)) {
        solvedIds.add(fact.problemId);
      }
    }
    return { solvedIds: [...solvedIds] };
  });
}

async function readCourseEpisodeFacts(
  tx: LearnerTransaction,
  learnerId: string,
  subject: CoursePracticeSubject,
) {
  const rows = await tx
    .select({
      facts: practiceCompletedEpisodes.episodeFacts,
      grade: practiceCompletedEpisodes.grade,
      mode: practiceCompletedEpisodes.mode,
      completedAt: practiceCompletedEpisodes.completedAt,
      receiptMode: practiceFinishReceipts.episodeMode,
      receiptGrade: practiceFinishReceipts.grade,
      receiptSubject: practiceFinishReceipts.subject,
      receiptPlan: practiceFinishReceipts.coursePlan,
    })
    .from(practiceCompletedEpisodes)
    .leftJoin(
      practiceFinishReceipts,
      and(
        eq(
          practiceFinishReceipts.learnerId,
          practiceCompletedEpisodes.learnerId,
        ),
        eq(
          practiceFinishReceipts.sessionId,
          practiceCompletedEpisodes.sessionId,
        ),
      ),
    )
    .where(
      and(
        eq(practiceCompletedEpisodes.learnerId, learnerId),
        eq(practiceCompletedEpisodes.subject, subject),
      ),
    )
    .orderBy(
      desc(practiceCompletedEpisodes.completedAt),
      desc(practiceCompletedEpisodes.sessionId),
    )
    .limit(50);
  return rows.map((row) => {
    const facts = validateCompletedEpisode(row.mode, row.facts);
    if (
      row.grade !== 5 ||
      row.mode !== row.receiptMode ||
      row.receiptGrade !== 5 ||
      row.receiptSubject !== subject ||
      facts?.version !== 2 ||
      episodeCourse(facts) !== subject ||
      JSON.stringify(facts.plan) !==
        JSON.stringify(validateCorePracticePlan(row.receiptPlan))
    )
      throw new Error("Course Practice history could not be verified.");
    return { completedAt: row.completedAt, problems: facts.problems };
  });
}

export async function readBoundCoursePracticePlan(
  context: AuthenticatedLearner,
  sessionId: unknown,
  subject: PracticeSubject,
) {
  if (typeof sessionId !== "string" || !SESSION_ID.test(sessionId))
    throw new Error("Invalid Practice session.");
  const { learnerId } = context;
  return await withAuthenticatedLearner(context, async (tx) => {
    const [receipt] = await tx
      .select({
        subject: practiceFinishReceipts.subject,
        grade: practiceFinishReceipts.grade,
        plan: practiceFinishReceipts.coursePlan,
      })
      .from(practiceFinishReceipts)
      .where(
        and(
          eq(practiceFinishReceipts.learnerId, learnerId),
          eq(practiceFinishReceipts.sessionId, sessionId),
        ),
      );
    const selectedReceipt = await findSelectedReceipt(tx, learnerId, sessionId);
    if (selectedReceipt) {
      const selected = readSelectedEpisode(selectedReceipt.episodeFacts);
      if (!selected || selected.plan.subject !== subject)
        throw new Error("Course Practice is unavailable.");
      return selected.plan;
    }
    if (receipt && (receipt.subject !== subject || receipt.grade !== 5))
      throw new Error("Course Practice is unavailable.");
    const [reservation] = receipt
      ? []
      : await tx
          .select({ plan: practiceRussianPlans.plan })
          .from(practiceRussianPlans)
          .where(
            and(
              eq(practiceRussianPlans.learnerId, learnerId),
              eq(practiceRussianPlans.sessionId, sessionId),
            ),
          );
    const plan = readReservedPlan((receipt ?? reservation)?.plan);
    if (!plan || !("subject" in plan) || plan.subject !== subject)
      throw new Error("Course Practice is unavailable.");
    return plan;
  });
}

export function reserveCoursePractice(
  context: AuthenticatedLearner,
  sessionId: string,
  allowNew: boolean,
  subject: CoursePracticeSubject,
  admissions?: true,
): Promise<CoursePracticePlan>;
export function reserveCoursePractice(
  context: AuthenticatedLearner,
  sessionId: string,
  allowNew: boolean,
  subject: PracticeSubject,
  admissions: undefined,
  selectedProblemId: string,
): Promise<SelectedPracticePlan>;
export async function reserveCoursePractice(
  context: AuthenticatedLearner,
  sessionId: string,
  allowNew: boolean,
  subject: PracticeSubject,
  admissions?: true,
  selectedProblemId?: string,
) {
  if (typeof sessionId !== "string" || !SESSION_ID.test(sessionId))
    throw new Error("Invalid Practice session.");
  const { learnerId } = context;
  return withAuthenticatedLearner(context, async (tx, learner) => {
    if (!learner || learner.legacyImportHash === null)
      throw new Error("Legacy Progress import is required.");
    const [saved] = await tx
      .select()
      .from(practiceRussianPlans)
      .where(
        and(
          eq(practiceRussianPlans.learnerId, learnerId),
          eq(practiceRussianPlans.sessionId, sessionId),
        ),
      );
    if (saved) {
      if (saved.plan === null)
        throw new Error("Course Practice start was cancelled.");
      const plan = readReservedPlan(saved.plan);
      if (
        !plan ||
        !("subject" in plan) ||
        plan.subject !== subject ||
        (selectedProblemId === undefined
          ? plan.version === SELECTED_PRACTICE_VERSION
          : plan.version !== SELECTED_PRACTICE_VERSION ||
            plan.problemIds[0] !== selectedProblemId)
      )
        throw new Error("Invalid course Practice plan.");
      return plan;
    }
    if (!allowNew) throw new Error("Course Practice start is unavailable.");
    const [finished] = await tx
      .select({ id: practiceFinishReceipts.sessionId })
      .from(practiceFinishReceipts)
      .where(
        and(
          eq(practiceFinishReceipts.learnerId, learnerId),
          eq(practiceFinishReceipts.sessionId, sessionId),
        ),
      );
    if (finished || (await findSelectedReceipt(tx, learnerId, sessionId)))
      throw new Error("Practice already finished.");
    if (selectedProblemId !== undefined) {
      const plan = selectedPracticePlan(subject, selectedProblemId);
      if (admissions || !plan)
        throw new Error("Selected Practice is unavailable.");
      await tx.insert(practiceRussianPlans).values({
        learnerId,
        sessionId,
        plan: { plan, activity: emptySelectedActivity },
      });
      return plan;
    }
    if (!isCoursePracticeSubject(subject))
      throw new Error("Invalid ordinary Practice course.");
    if (admissions) {
      if (!supervisedCourseAdmissionEnabled(subject))
        throw new Error("Supervised Practice start is unavailable.");
      const plan = supervisedCoursePlan(subject);
      await tx
        .insert(practiceRussianPlans)
        .values({ learnerId, sessionId, plan });
      return plan;
    }
    const [total] = await tx
      .select({
        count: count(),
        hasOrdinaryFinish: sql<boolean>`coalesce(bool_or(
          ${practiceFinishReceipts.coursePlan} IS DISTINCT FROM ${JSON.stringify(supervisedCoursePlan(subject))}::jsonb
        ), false)`,
      })
      .from(practiceFinishReceipts)
      .where(
        and(
          eq(practiceFinishReceipts.learnerId, learnerId),
          eq(practiceFinishReceipts.subject, subject),
        ),
      );
    // Preserve the first ordinary plan after any number of supervised finishes.
    const finishes = total.hasOrdinaryFinish ? total.count : 0;
    const episodes = finishes
      ? await readCourseEpisodeFacts(tx, learnerId, subject)
      : [];
    const expandedBankEnabled = expandedCoursePracticeEnabled(subject);
    const informaticsTransfer =
      subject === "informatics" &&
      finishes > 0 &&
      practiceCourseContent.informatics.bank.length > 30 &&
      (informaticsLearningQualityEnabled() || expandedBankEnabled)
        ? {
            possiblySeenTargetIds:
              finishes > episodes.length
                ? await readPrunedInformaticsTransferTargets(tx, learnerId)
                : [],
          }
        : undefined;
    const plan = composeCoursePracticePlan(
      subject,
      episodes.map(({ problems }) => problems),
      finishes,
      informaticsTransfer,
      expandedBankEnabled,
    );
    await tx
      .insert(practiceRussianPlans)
      .values({ learnerId, sessionId, plan });
    return plan;
  });
}

async function readPrunedInformaticsTransferTargets(
  tx: LearnerTransaction,
  learnerId: string,
) {
  // Pruned receipts retain the issued plan, so its completed prefix is unknown.
  const targetId = sql<string>`planned.id`;
  const rows = await tx
    .selectDistinct({ id: targetId })
    .from(practiceFinishReceipts)
    .crossJoin(
      sql`jsonb_array_elements_text(${practiceFinishReceipts.coursePlan}->'problemIds') AS planned(id)`,
    )
    .leftJoin(
      practiceCompletedEpisodes,
      and(
        eq(
          practiceCompletedEpisodes.learnerId,
          practiceFinishReceipts.learnerId,
        ),
        eq(
          practiceCompletedEpisodes.sessionId,
          practiceFinishReceipts.sessionId,
        ),
      ),
    )
    .where(
      and(
        eq(practiceFinishReceipts.learnerId, learnerId),
        eq(practiceFinishReceipts.subject, "informatics"),
        isNull(practiceCompletedEpisodes.sessionId),
        inArray(
          targetId,
          INFORMATICS_TRANSFERS.map(([, target]) => target),
        ),
      ),
    );
  return rows.map(({ id }) => id);
}

export async function cancelCoursePracticeStart(
  context: AuthenticatedLearner,
  sessionId: string,
  allowNew: boolean,
  subject: PracticeSubject,
) {
  if (typeof sessionId !== "string" || !SESSION_ID.test(sessionId))
    throw new Error("Invalid Practice session.");
  const { learnerId } = context;
  await withAuthenticatedLearner(context, async (tx) => {
    const key = and(
      eq(practiceRussianPlans.learnerId, learnerId),
      eq(practiceRussianPlans.sessionId, sessionId),
    );
    const [saved] = await tx
      .select({ plan: practiceRussianPlans.plan })
      .from(practiceRussianPlans)
      .where(key);
    if (saved) {
      if (saved.plan === null) return;
      const plan = readReservedPlan(saved.plan);
      if (!plan || !("subject" in plan) || plan.subject !== subject)
        throw new Error("Practice session belongs to another course.");
      await tx.update(practiceRussianPlans).set({ plan: null }).where(key);
      return;
    }
    if (allowNew) {
      // A marker on the shared key fences a delayed Start for either course.
      await tx
        .insert(practiceRussianPlans)
        .values({ learnerId, sessionId, plan: null });
    }
  });
}

export async function readCourseProgress(
  context: AuthenticatedLearner,
  subject: CoursePracticeSubject,
) {
  return withAuthenticatedLearner(context, async (tx) => {
    const episodes = await readCourseEpisodeFacts(
      tx,
      context.learnerId,
      subject,
    );
    const { bank, skills } = practiceCourseContent[subject];
    const itemSkills = new Map<string, string>(
      bank.map(({ id, skill }) => [id, skill]),
    );
    return {
      since: episodes.at(-1)?.completedAt.toISOString() ?? null,
      skills: Object.entries(skills).map(([skill, label]) => {
        const facts = episodes.flatMap(({ problems }) =>
          problems.filter(
            ({ problemId }) => itemSkills.get(problemId) === skill,
          ),
        );
        return {
          label,
          correct: facts.filter((fact) => fact.outcome === "eventually-correct")
            .length,
          unassisted: facts.filter(unassistedSuccess).length,
          hinted: facts.filter((fact) => fact.hintLevelsExposed.length > 0)
            .length,
          withoutSubmission: facts.filter(
            (fact) => fact.validSubmissionCount === 0,
          ).length,
          skipped: facts.filter((fact) => fact.skipped).length,
        };
      }),
    };
  });
}

export async function readAdaptiveCorePlan(
  context: AuthenticatedLearner,
  length: 3 | 5 | 10,
) {
  return withAuthenticatedLearner(context, async (tx, learner) => {
    if (learner.legacyImportHash === null)
      throw new Error("Legacy Progress import is required.");
    const rows = await tx
      .select({
        facts: practiceCompletedEpisodes.episodeFacts,
        mode: practiceCompletedEpisodes.mode,
        receiptMode: practiceFinishReceipts.episodeMode,
        receiptPackId: practiceFinishReceipts.packId,
      })
      .from(practiceCompletedEpisodes)
      .innerJoin(
        practiceFinishReceipts,
        and(
          eq(
            practiceFinishReceipts.learnerId,
            practiceCompletedEpisodes.learnerId,
          ),
          eq(
            practiceFinishReceipts.sessionId,
            practiceCompletedEpisodes.sessionId,
          ),
        ),
      )
      .where(
        and(
          eq(practiceCompletedEpisodes.learnerId, context.learnerId),
          sql`${practiceCompletedEpisodes.mode} <> 'review'`,
          sql`${episodeSubject} = 'mathematics'`,
        ),
      )
      .orderBy(
        desc(practiceCompletedEpisodes.completedAt),
        desc(practiceCompletedEpisodes.sessionId),
      )
      .limit(50);
    const episodes = rows
      .map((row) => {
        if (row.receiptMode !== null && row.receiptMode !== row.mode)
          throw new Error("Adaptive Practice history could not be verified.");
        if (row.receiptPackId !== null) {
          const facts = validatePackEpisodeStructure(row.facts);
          if (
            !isStoredPackId(row.receiptPackId) ||
            row.mode !== "pack" ||
            row.receiptMode !== "pack" ||
            !facts
          )
            throw new Error("Adaptive Practice history could not be verified.");
          const knownPackId = packIdFromCompletedProblemIds(
            facts.problems.map(({ problemId }) => problemId),
          );
          const pack = packById(row.receiptPackId);
          if (pack ? knownPackId !== pack.id : knownPackId !== null)
            throw new Error("Adaptive Practice history could not be verified.");
          if (!pack) return null;
        }
        const observations = readAdaptiveEpisodeObservations(
          row.mode,
          row.facts,
        );
        if (
          !observations ||
          observations.some(
            ({ problemId, checkpoint }) =>
              checkpoint !== null &&
              getProblemDefinition(problemId).reasoningCheckpoint?.id !==
                checkpoint.checkpointId,
          )
        )
          throw new Error("Adaptive Practice history could not be verified.");
        return observations;
      })
      .filter((episode) => episode !== null);
    const [durable] = await tx
      .select({ total: count() })
      .from(practiceFinishReceipts)
      .where(
        and(
          eq(practiceFinishReceipts.learnerId, context.learnerId),
          sql`${practiceFinishReceipts.episodeMode} IS DISTINCT FROM 'review'`,
          mathReceipt,
        ),
      );
    return composeAdaptiveCorePlan(length, episodes, durable.total);
  });
}

export async function readNextUsefulProblem(
  context: AuthenticatedLearner,
): Promise<null | Readonly<{
  problemId:
    | "brothers-ages-products"
    | "parrots-guaranteed-colors"
    | "pages-without-digit-one";
  reason: string;
}>> {
  const { availability } = await readAdaptiveRecommendation(context);
  return availability.status === "recommendation"
    ? { problemId: availability.problemId, reason: availability.reason }
    : null;
}

export async function readAdaptiveRecommendation(
  context: AuthenticatedLearner,
): Promise<
  Readonly<{
    availability: AdaptiveRecommendationResult;
    hasPracticeHistory: boolean;
    adaptiveCoreAvailable?: true;
  }>
> {
  return withAuthenticatedLearner(context, async (tx) => {
    const learnerId = context.learnerId;
    const [row] = await tx
      .select()
      .from(learners)
      .where(eq(learners.id, learnerId));
    if (!row || row.legacyImportHash === null)
      throw new Error("Legacy Progress import is required.");
    const { guarantee, impossibility, enumeration } = validatedBuckets(
      row.guaranteeEvidence,
      row.impossibilityEvidence,
      row.enumerationEvidence,
    );
    const hasVerifiedFacts =
      facts(guarantee, impossibility, enumeration).length > 0;
    const usage = await tx
      .select()
      .from(practiceAdaptiveTargetUsage)
      .where(eq(practiceAdaptiveTargetUsage.learnerId, learnerId));
    const closedTargets = usage.map((row) => {
      if (!isAdaptiveTargetId(row.problemId))
        throw new Error("Adaptive usage could not be verified.");
      return row.problemId;
    });
    const receipts = await tx
      .select({ mode: practiceFinishReceipts.episodeMode })
      .from(practiceFinishReceipts)
      .where(and(eq(practiceFinishReceipts.learnerId, learnerId), mathReceipt));
    if (
      receipts.some(
        (receipt) =>
          receipt.mode !== null &&
          !["core", "transfer", "exploration", "pack", "review"].includes(
            receipt.mode,
          ),
      )
    )
      throw new Error("Practice receipt could not be verified.");
    const hasPracticeHistory =
      hasVerifiedFacts || usage.length > 0 || receipts.length > 0;
    // A rollback deployment keeps the v2 Finish and durable ledger protocol,
    // while pausing new adaptive entry until the forward build is restored.
    const availability: AdaptiveRecommendationResult =
      process.env.ADAPTIVE_RELEASE_MODE === "rollback"
        ? { status: "none" }
        : getAdaptiveRecommendation({
            guarantee,
            impossibility,
            enumeration,
            hasPracticeFinish: receipts.some(
              (receipt) => receipt.mode !== "review",
            ),
            closedTargets,
          });
    return {
      availability,
      hasPracticeHistory,
      ...(adaptiveCoreAdmissionEnabled()
        ? { adaptiveCoreAvailable: true as const }
        : {}),
    };
  });
}

export async function readLearnerProgress(
  context: AuthenticatedLearner,
): Promise<
  readonly [
    LearnerProgressInterpretation,
    LearnerProgressInterpretation,
    LearnerProgressInterpretation,
  ]
> {
  return withAuthenticatedLearner(context, async (tx) => {
    const learnerId = context.learnerId;
    const [row] = await tx
      .select()
      .from(learners)
      .where(eq(learners.id, learnerId));
    if (!row || row.legacyImportHash === null)
      throw new Error("Legacy Progress import is required.");
    const { guarantee, impossibility, enumeration } = validatedBuckets(
      row.guaranteeEvidence,
      row.impossibilityEvidence,
      row.enumerationEvidence,
    );
    const first = deriveGuaranteeProgressInterpretation(guarantee);
    const second = deriveImpossibilityProgressInterpretation(impossibility);
    const third = deriveEnumerationProgressInterpretation(enumeration);
    return [
      {
        learnerLabel: first.learnerLabel,
        progressGroup: first.progressGroup,
        conclusion: first.conclusion,
      },
      {
        learnerLabel: second.learnerLabel,
        progressGroup: second.progressGroup,
        conclusion: second.conclusion,
      },
      {
        learnerLabel: third.learnerLabel,
        progressGroup: third.progressGroup,
        conclusion: third.conclusion,
      },
    ];
  });
}

const eligibleReviewSource = sql`coalesce(subject, 'mathematics') = 'mathematics' AND mode = 'core'
  AND CASE WHEN jsonb_typeof(episode_facts->'problems') = 'array' THEN
    CASE WHEN episode_facts->>'version' = '2'
        AND episode_facts->'plan'->>'version' = '2'
      THEN EXISTS (
        SELECT 1 FROM jsonb_array_elements(episode_facts->'problems') AS fact
        WHERE fact->>'problemId' = 'coinciding-seats'
          AND fact->>'outcome' = 'eventually-correct'
          AND fact->>'solutionExposed' = 'false'
      )
      ELSE episode_facts->'problems'->0->>'problemId' = 'coinciding-seats'
        AND episode_facts->'problems'->0->>'outcome' = 'eventually-correct'
        AND episode_facts->'problems'->0->>'solutionExposed' = 'false'
    END
  ELSE false END
  AND CASE WHEN jsonb_typeof(episode_facts->'problems') = 'array' THEN
    CASE episode_facts->>'version'
      WHEN '1' THEN jsonb_array_length(episode_facts->'problems') = 3
      WHEN '2' THEN CASE WHEN jsonb_typeof(episode_facts->'plan'->'problemIds') = 'array'
        THEN jsonb_array_length(episode_facts->'problems') =
             jsonb_array_length(episode_facts->'plan'->'problemIds')
        ELSE false END
      ELSE false END
    ELSE false END`;

const eligibleUnassignedReviewSource = sql`${eligibleReviewSource}
  AND NOT EXISTS (SELECT 1 FROM practice_review_assignments a
    WHERE a.learner_id = practice_completed_episodes.learner_id
      AND a.review_source_session_id = practice_completed_episodes.session_id)`;

export async function readReviewAvailability(
  context: AuthenticatedLearner,
): Promise<boolean> {
  return withAuthenticatedLearner(context, async (tx) => {
    const learnerId = context.learnerId;
    const db = tx;
    const [pending] = await db
      .select()
      .from(practiceReviewAssignments)
      .where(
        and(
          eq(practiceReviewAssignments.learnerId, learnerId),
          sql`NOT EXISTS (SELECT 1 FROM practice_finish_receipts r WHERE r.learner_id = practice_review_assignments.learner_id AND r.session_id = practice_review_assignments.session_id)`,
        ),
      )
      .limit(1);
    if (pending) return true;
    const [source] = await db
      .select()
      .from(practiceCompletedEpisodes)
      .where(
        and(
          eq(practiceCompletedEpisodes.learnerId, learnerId),
          eligibleUnassignedReviewSource,
        ),
      )
      .orderBy(
        desc(practiceCompletedEpisodes.completedAt),
        desc(practiceCompletedEpisodes.sessionId),
      )
      .limit(1);
    if (!source) return false;
    if (!isEligibleReviewSource(source.mode, source.episodeFacts))
      throw new Error("Review source could not be verified.");
    return true;
  });
}

export async function startReview(
  context: AuthenticatedLearner,
): Promise<string | null> {
  const learnerId = context.learnerId;
  return withAuthenticatedLearner(context, async (tx, learner) => {
    if (!learner || learner.legacyImportHash === null)
      throw new Error("Legacy Progress import is required.");
    // Concurrent starts and lost browser snapshots reuse the same pending attempt.
    const [pending] = await tx
      .select()
      .from(practiceReviewAssignments)
      .where(
        and(
          eq(practiceReviewAssignments.learnerId, learnerId),
          sql`NOT EXISTS (SELECT 1 FROM practice_finish_receipts r WHERE r.learner_id = practice_review_assignments.learner_id AND r.session_id = practice_review_assignments.session_id)`,
        ),
      )
      .limit(1);
    if (pending) return pending.sessionId;
    const [source] = await tx
      .select()
      .from(practiceCompletedEpisodes)
      .where(
        and(
          eq(practiceCompletedEpisodes.learnerId, learnerId),
          eligibleUnassignedReviewSource,
        ),
      )
      .orderBy(
        desc(practiceCompletedEpisodes.completedAt),
        desc(practiceCompletedEpisodes.sessionId),
      )
      .limit(1);
    if (!source) return null;
    if (!isEligibleReviewSource(source.mode, source.episodeFacts))
      throw new Error("Review source could not be verified.");
    const sessionId = randomUUID();
    await tx.insert(practiceReviewAssignments).values({
      learnerId,
      sessionId,
      reviewSourceSessionId: source.sessionId,
    });
    return sessionId;
  });
}

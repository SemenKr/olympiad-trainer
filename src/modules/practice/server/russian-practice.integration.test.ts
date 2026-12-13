import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  createTestLearner,
  learnerContext,
} from "../../../test/learner-fixture";
import { getProgressDb } from "./progress-db";
import {
  importLegacyProgress,
  cancelCoursePracticeStart,
  readReviewAvailability,
  readBoundCoursePracticePlan,
  startReview,
  persistFinishContributions,
  readAdaptiveRecommendation,
  readLearnerProgress,
  readRecentPracticeEpisodes,
  readCourseProgress,
  readPracticeJourneyTotal,
  reserveCoursePractice,
} from "./learner-progress-persistence";
import {
  learners,
  practiceCompletedEpisodes,
  practiceFinishReceipts,
  practiceJourneyAwards,
  practiceRussianPlans,
  practiceReviewAssignments,
} from "./progress-schema";
import type { CompletedPracticeProblemFact } from "../application/completed-practice-episode";
import {
  RUSSIAN_BANK,
  RUSSIAN_REHEARSAL_BANK,
} from "../domain/practice-course";
import { RUSSIAN_BATCH_3 } from "../domain/russian-rehearsal-bank";

const testUrl = process.env.DATABASE_TEST_URL;

function answered(problemId: string): CompletedPracticeProblemFact {
  return {
    problemId,
    outcome: "eventually-correct",
    skipped: false,
    validSubmissionCount: 1,
    hintLevelsExposed: [],
    solutionExposed: false,
    checkpoint: null,
  };
}

describe.skipIf(!testUrl)("Grade 5 Russian PostgreSQL", () => {
  let learnerId: string;
  beforeEach(async () => {
    process.env.DATABASE_URL = testUrl;
    learnerId = await createTestLearner(randomUUID());
  });
  afterEach(async () => {
    for (const table of [
      practiceRussianPlans,
      practiceReviewAssignments,
      practiceJourneyAwards,
      practiceCompletedEpisodes,
      practiceFinishReceipts,
    ])
      await getProgressDb().delete(table).where(eq(table.learnerId, learnerId));
    await getProgressDb().delete(learners).where(eq(learners.id, learnerId));
  });

  it("isolates courses and replays first Finish after the plan reservation is consumed", async () => {
    const owner = learnerContext(learnerId);
    await importLegacyProgress(owner, null);
    const mathBefore = await readAdaptiveRecommendation(owner);
    const mathEvidence = await readLearnerProgress(owner);
    const sessionId = randomUUID();
    await expect(
      reserveCoursePractice(owner, sessionId, false, "russian"),
    ).rejects.toThrow();
    const [plan, retry] = await Promise.all([
      reserveCoursePractice(owner, sessionId, true, "russian"),
      reserveCoursePractice(owner, sessionId, true, "russian"),
    ]);
    expect(retry).toEqual(plan);
    expect(
      await readBoundCoursePracticePlan(owner, sessionId, "russian"),
    ).toEqual(plan);
    expect(
      await reserveCoursePractice(owner, sessionId, false, "russian"),
    ).toEqual(plan);
    expect(plan.problemIds).toEqual(["ru5-01", "ru5-06", "ru5-11"]);
    const finish = {
      mode: "core",
      facts: { version: 2, plan, problems: [answered(plan.problemIds[0])] },
    };
    const save = () =>
      persistFinishContributions(owner, sessionId, [], undefined, finish, 3);
    await expect(
      persistFinishContributions(owner, sessionId, [], undefined, finish, 2),
    ).rejects.toThrow();
    await expect(
      persistFinishContributions(owner, sessionId, []),
    ).rejects.toThrow();
    const [first, replay] = await Promise.all([save(), save()]);
    expect(first).toMatchObject({ earnedXp: 10, totalXp: 10 });
    expect(replay).toEqual(first);
    await expect(save()).resolves.toEqual(first);
    expect(
      await readBoundCoursePracticePlan(owner, sessionId, "russian"),
    ).toEqual(plan);
    expect(await readPracticeJourneyTotal(owner)).toBe(10);
    await expect(
      persistFinishContributions(
        owner,
        sessionId,
        [],
        undefined,
        {
          ...finish,
          facts: { ...finish.facts, problems: plan.problemIds.map(answered) },
        },
        3,
      ),
    ).rejects.toThrow(/changed/);
    expect(await readRecentPracticeEpisodes(owner)).toEqual([]);
    expect(await readRecentPracticeEpisodes(owner, "russian")).toHaveLength(1);
    expect(
      (await readCourseProgress(owner, "russian")).skills[0],
    ).toMatchObject({
      correct: 1,
      unassisted: 1,
    });
    expect(await readAdaptiveRecommendation(owner)).toEqual(mathBefore);
    expect(await readLearnerProgress(owner)).toEqual(mathEvidence);
    const mathId = randomUUID();
    expect(await persistFinishContributions(owner, mathId, [])).toBeNull();
    expect(await persistFinishContributions(owner, mathId, [])).toBeNull();
    expect(await readPracticeJourneyTotal(owner)).toBe(10);
  });

  it("prunes Russian attempts independently and retains math Review provenance", async () => {
    const owner = learnerContext(learnerId);
    await importLegacyProgress(owner, null);
    const cancelId = randomUUID();
    await reserveCoursePractice(owner, cancelId, true, "russian");
    await cancelCoursePracticeStart(owner, cancelId, true, "russian");
    await cancelCoursePracticeStart(owner, cancelId, false, "russian");
    await expect(
      readBoundCoursePracticePlan(owner, cancelId, "russian"),
    ).rejects.toThrow(/unavailable/);
    await expect(
      reserveCoursePractice(owner, cancelId, true, "russian"),
    ).rejects.toThrow(/cancelled/);

    const mathId = randomUUID();
    await persistFinishContributions(owner, mathId, [], undefined, {
      mode: "core",
      facts: {
        version: 1,
        problems: [
          "coinciding-seats",
          "guaranteed-sock-pair",
          "table-impossible-sums",
        ].map(answered),
      },
    });
    expect(await readReviewAvailability(owner)).toBe(true);
    const reviewId = await startReview(owner);

    const oldest = randomUUID();
    for (const [index, sessionId] of [
      oldest,
      ...Array.from({ length: 50 }, () => randomUUID()),
    ].entries()) {
      const plan = await reserveCoursePractice(
        owner,
        sessionId,
        true,
        "russian",
      );
      const first = answered(plan.problemIds[0]);
      const finish = {
        mode: "core",
        facts: { version: 2, plan, problems: [first] },
      };
      if (index === 0) {
        await expect(
          persistFinishContributions(
            owner,
            sessionId,
            [],
            undefined,
            {
              ...finish,
              facts: {
                ...finish.facts,
                problems: [
                  {
                    ...first,
                    validSubmissionCount: 0,
                    outcome: "no-valid-submissions",
                    solutionExposed: true,
                  },
                ],
              },
            },
            3,
          ),
        ).rejects.toThrow();
      }
      await persistFinishContributions(
        owner,
        sessionId,
        [],
        undefined,
        finish,
        3,
      );
    }
    expect(await startReview(owner)).toBe(reviewId);
    expect(await readRecentPracticeEpisodes(owner)).toHaveLength(1);
    expect(await readRecentPracticeEpisodes(owner, "russian")).toHaveLength(10);
    const episodes = await getProgressDb()
      .select()
      .from(practiceCompletedEpisodes)
      .where(eq(practiceCompletedEpisodes.learnerId, learnerId));
    expect(episodes.filter((row) => row.subject === "russian")).toHaveLength(
      50,
    );
    expect(episodes.some((row) => row.sessionId === oldest)).toBe(false);
    expect(episodes.some((row) => row.sessionId === mathId)).toBe(true);
    const receipts = await getProgressDb()
      .select()
      .from(practiceFinishReceipts)
      .where(eq(practiceFinishReceipts.learnerId, learnerId));
    expect(
      receipts.some(
        (row) => row.sessionId === oldest && row.subject === "russian",
      ),
    ).toBe(true);
  });

  it("reaches all 60 local tasks and resumes a Batch 3 plan after closing admission", async () => {
    const owner = learnerContext(learnerId);
    await importLegacyProgress(owner, null);
    const rehearsalIds = new Set(
      RUSSIAN_REHEARSAL_BANK.slice(RUSSIAN_BANK.length).map(({ id }) => id),
    );
    const batch3Ids = new Set<string>(RUSSIAN_BATCH_3.map(({ id }) => id));
    const seen = new Set<string>();
    let replayChecked = false;
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("VERCEL_TARGET_ENV", undefined);
    vi.stubEnv("RUSSIAN_PRACTICE_TEST_ENABLED", "true");
    try {
      for (
        let finishCount = 0;
        finishCount < 30 && seen.size < RUSSIAN_REHEARSAL_BANK.length;
        finishCount++
      ) {
        const sessionId = randomUUID();
        const plan = await reserveCoursePractice(
          owner,
          sessionId,
          true,
          "russian",
        );
        for (const id of plan.problemIds) seen.add(id);
        if (finishCount === 0)
          expect(plan.problemIds).toEqual(["ru5-01", "ru5-06", "ru5-11"]);
        const finish = {
          mode: "core",
          facts: { version: 2, plan, problems: plan.problemIds.map(answered) },
        };
        const save = () =>
          persistFinishContributions(
            owner,
            sessionId,
            [],
            undefined,
            finish,
            plan.version,
          );
        if (replayChecked || !plan.problemIds.some((id) => batch3Ids.has(id))) {
          await save();
          continue;
        }

        vi.stubEnv("RUSSIAN_PRACTICE_TEST_ENABLED", undefined);
        expect(
          await reserveCoursePractice(owner, sessionId, false, "russian"),
        ).toEqual(plan);
        expect(
          await readBoundCoursePracticePlan(owner, sessionId, "russian"),
        ).toEqual(plan);
        const total = await readPracticeJourneyTotal(owner);
        const result = await save();
        expect(result).toMatchObject({ earnedXp: 30, totalXp: total + 30 });
        expect(await save()).toEqual(result);
        const normal = await reserveCoursePractice(
          owner,
          randomUUID(),
          true,
          "russian",
        );
        expect(normal.problemIds.some((id) => rehearsalIds.has(id))).toBe(
          false,
        );
        replayChecked = true;
        vi.stubEnv("RUSSIAN_PRACTICE_TEST_ENABLED", "true");
      }
      expect(replayChecked).toBe(true);
      expect(seen).toEqual(new Set(RUSSIAN_REHEARSAL_BANK.map(({ id }) => id)));
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

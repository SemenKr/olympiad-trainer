import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTestLearner,
  learnerContext,
} from "../../../test/learner-fixture";
import { getProgressDb } from "./progress-db";
import {
  learners,
  practiceCompletedEpisodes,
  practiceJourneyAwards,
  practiceFinishReceipts,
  practiceRussianPlans,
} from "./progress-schema";
import {
  cancelCoursePracticeStart,
  importLegacyProgress,
  persistFinishContributions,
  readBoundCoursePracticePlan,
  readCourseProgress,
  readPracticeJourneyTotal,
  readRecentPracticeEpisodes,
  reserveCoursePractice,
} from "./learner-progress-persistence";
import type { CoursePracticePlan } from "../domain/practice-course";
import { composeCoursePracticePlan } from "../application/russian-practice-planner";
vi.mock("server-only", () => ({}));

const testUrl = process.env.DATABASE_TEST_URL;
describe.skipIf(!testUrl)(
  "Informatics reservation, Finish and retention",
  () => {
    let id: string;
    beforeEach(async () => {
      process.env.DATABASE_URL = testUrl;
      id = await createTestLearner(randomUUID());
      await importLegacyProgress(learnerContext(id), null);
    });
    afterEach(async () => {
      vi.unstubAllEnvs();
      for (const table of [
        practiceJourneyAwards,
        practiceCompletedEpisodes,
        practiceFinishReceipts,
        practiceRussianPlans,
      ])
        await getProgressDb().delete(table).where(eq(table.learnerId, id));
      await getProgressDb().delete(learners).where(eq(learners.id, id));
    });

    function finish(
      plan: CoursePracticePlan,
      problemIds: readonly string[] = plan.problemIds.slice(0, 1),
    ) {
      return {
        mode: "core",
        facts: {
          version: 2,
          plan,
          problems: problemIds.map((problemId) => ({
            problemId,
            outcome: "eventually-correct" as const,
            skipped: false,
            validSubmissionCount: 1,
            hintLevelsExposed: [],
            solutionExposed: false,
            checkpoint: null,
          })),
        },
      };
    }

    it("serializes competing subject starts and fences cancellation across subjects", async () => {
      const owner = learnerContext(id);
      const session = randomUUID();
      const results = await Promise.allSettled(
        (["russian", "informatics"] as const).map((subject) =>
          reserveCoursePractice(owner, session, true, subject),
        ),
      );
      expect(
        results.filter((result) => result.status === "fulfilled"),
      ).toHaveLength(1);
      const winner =
        results[0].status === "fulfilled" ? "russian" : "informatics";
      const loser = winner === "russian" ? "informatics" : "russian";
      await expect(
        cancelCoursePracticeStart(owner, session, true, loser),
      ).rejects.toThrow();
      const resumed = await reserveCoursePractice(
        owner,
        session,
        false,
        winner,
      );
      expect(resumed.subject).toBe(winner);
      await cancelCoursePracticeStart(owner, session, false, winner);
      await expect(
        reserveCoursePractice(owner, session, true, loser),
      ).rejects.toThrow(/cancelled/);
    });

    it("rejects cross-course Finish and replays the original award after pruning with admission closed", async () => {
      const owner = learnerContext(id);
      const firstId = randomUUID();
      await expect(
        reserveCoursePractice(owner, firstId, false, "informatics"),
      ).rejects.toThrow();
      const first = await reserveCoursePractice(
        owner,
        firstId,
        true,
        "informatics",
      );
      expect(first).toMatchObject({
        version: 4,
        grade: 5,
        subject: "informatics",
        policy: 1,
      });
      expect(
        await reserveCoursePractice(owner, firstId, false, "informatics"),
      ).toEqual(first);
      await expect(
        readBoundCoursePracticePlan(owner, firstId, "russian"),
      ).rejects.toThrow();
      const bytes = JSON.stringify(finish(first));
      const replay = () =>
        persistFinishContributions(
          owner,
          firstId,
          [],
          undefined,
          JSON.parse(bytes),
          4,
        );
      for (const incompatible of [undefined, 2, 3])
        await expect(
          persistFinishContributions(
            owner,
            firstId,
            [],
            undefined,
            JSON.parse(bytes),
            incompatible,
          ),
        ).rejects.toThrow();
      const [awarded, duplicate] = await Promise.all([replay(), replay()]);
      expect(awarded).toMatchObject({ earnedXp: 10, totalXp: 10 });
      expect(duplicate).toEqual(awarded);
      const changed = finish(first);
      changed.facts.problems[0].validSubmissionCount++;
      await expect(
        persistFinishContributions(owner, firstId, [], undefined, changed, 4),
      ).rejects.toThrow(/changed/);
      const russian = randomUUID();
      const russianPlan = await reserveCoursePractice(
        owner,
        russian,
        true,
        "russian",
      );
      await persistFinishContributions(
        owner,
        russian,
        [],
        undefined,
        finish(russianPlan),
        3,
      );
      for (let n = 0; n < 50; n++) {
        const session = randomUUID();
        const plan = await reserveCoursePractice(
          owner,
          session,
          true,
          "informatics",
        );
        await persistFinishContributions(
          owner,
          session,
          [],
          undefined,
          finish(plan),
          4,
        );
      }
      const pruned = await getProgressDb()
        .select()
        .from(practiceCompletedEpisodes)
        .where(
          and(
            eq(practiceCompletedEpisodes.learnerId, id),
            eq(practiceCompletedEpisodes.sessionId, firstId),
          ),
        );
      expect(pruned).toHaveLength(0);
      expect(
        await readBoundCoursePracticePlan(owner, firstId, "informatics"),
      ).toEqual(first);
      expect(await replay()).toEqual(awarded);
      expect(await readPracticeJourneyTotal(owner)).toBe(520);
      expect(await readRecentPracticeEpisodes(owner)).toHaveLength(0);
      expect(await readRecentPracticeEpisodes(owner, "russian")).toHaveLength(
        1,
      );
      expect(
        await readRecentPracticeEpisodes(owner, "informatics"),
      ).toHaveLength(10);
      const progress = await readCourseProgress(owner, "informatics");
      expect(
        progress.skills.reduce((sum, skill) => sum + skill.unassisted, 0),
      ).toBe(50);
    }, 30000);

    it("keeps old reservations stable, reads new IDs with issuance closed and guards pruned history", async () => {
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("VERCEL", undefined);
      vi.stubEnv("INFORMATICS_PRACTICE_TEST_ENABLED", "true");
      vi.stubEnv("INFORMATICS_LEARNING_QUALITY_TEST_ENABLED", undefined);
      const owner = learnerContext(id);
      const firstId = randomUUID();
      const first = await reserveCoursePractice(
        owner,
        firstId,
        true,
        "informatics",
      );
      expect(first.problemIds).toEqual(["inf5-01", "inf5-07", "inf5-13"]);
      const save = (session: string, bytes: string) =>
        persistFinishContributions(
          owner,
          session,
          [],
          undefined,
          JSON.parse(bytes),
          4,
        );
      const firstBytes = JSON.stringify(finish(first, first.problemIds));
      await save(firstId, firstBytes);

      const oldId = randomUUID();
      const oldPlan = await reserveCoursePractice(
        owner,
        oldId,
        true,
        "informatics",
      );
      expect(oldPlan.problemIds).toEqual(["inf5-09", "inf5-16", "inf5-22"]);
      vi.stubEnv("INFORMATICS_LEARNING_QUALITY_TEST_ENABLED", "true");
      expect(
        await reserveCoursePractice(owner, oldId, true, "informatics"),
      ).toEqual(oldPlan);

      const history = [finish(first, first.problemIds).facts.problems];
      const transfers = new Map<string, string>();
      for (let n = 1; n < 18 && !transfers.has("inf5-32"); n++) {
        const session = randomUUID();
        const plan = await reserveCoursePractice(
          owner,
          session,
          true,
          "informatics",
        );
        if (n === 1)
          expect(plan.problemIds).toEqual(["inf5-08", "inf5-16", "inf5-22"]);
        const target = plan.problemIds.find(
          (id) => id === "inf5-31" || id === "inf5-32",
        );
        const payload = finish(plan, plan.problemIds);
        const bytes = JSON.stringify(payload);
        if (target) {
          expect(transfers.has(target)).toBe(false);
          transfers.set(target, session);
          vi.stubEnv("INFORMATICS_LEARNING_QUALITY_TEST_ENABLED", undefined);
          expect(
            await reserveCoursePractice(owner, session, false, "informatics"),
          ).toEqual(plan);
          expect(
            await readBoundCoursePracticePlan(owner, session, "informatics"),
          ).toEqual(plan);
          const [award, replay] = await Promise.all([
            save(session, bytes),
            save(session, bytes),
          ]);
          expect(award).toMatchObject({ earnedXp: 30, totalXp: (n + 1) * 30 });
          expect(replay).toEqual(award);
          vi.stubEnv("INFORMATICS_LEARNING_QUALITY_TEST_ENABLED", "true");
        } else {
          await save(session, bytes);
        }
        history.unshift(payload.facts.problems);
      }
      expect([...transfers.keys()]).toEqual(["inf5-31", "inf5-32"]);
      expect(await readPracticeJourneyTotal(owner)).toBe(history.length * 30);
      const completed = await readRecentPracticeEpisodes(owner, "informatics");
      expect(
        completed[0].problems.some(
          (problem) => problem.problemTitle === "Память на два результата",
        ),
      ).toBe(true);
      const prunedFacts = history.find((facts) =>
        facts.some(({ problemId }) => problemId === "inf5-31"),
      );
      await getProgressDb()
        .delete(practiceCompletedEpisodes)
        .where(
          and(
            eq(practiceCompletedEpisodes.learnerId, id),
            eq(practiceCompletedEpisodes.sessionId, transfers.get("inf5-31")!),
          ),
        );
      const retained = history.filter((facts) => facts !== prunedFacts);
      for (let n = history.length; n < history.length + 5; n++) {
        // Supply ordinary completed plans until the next ordinary Data slot.
        const session = randomUUID();
        const withoutReceiptEvidence = composeCoursePracticePlan(
          "informatics",
          retained,
          n,
          {
            possiblySeenTargetIds: [],
          },
        );
        const reserved = await reserveCoursePractice(
          owner,
          session,
          true,
          "informatics",
        );
        expect(reserved.problemIds).not.toContain("inf5-31");
        if (withoutReceiptEvidence.problemIds.includes("inf5-31")) return;
        const payload = finish(reserved, reserved.problemIds);
        await save(session, JSON.stringify(payload));
        retained.unshift(payload.facts.problems);
      }
      throw new Error("The pruned target did not get an eligible Data slot.");
    }, 30000);
  },
);

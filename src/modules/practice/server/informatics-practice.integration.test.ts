import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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
vi.mock("server-only", () => ({}));

const testUrl = process.env.DATABASE_TEST_URL;
describe.skipIf(!testUrl)(
  "Informatics reservation, Finish and retention",
  () => {
    let id: string;
    beforeAll(async () => {
      process.env.DATABASE_URL = testUrl;
      id = await createTestLearner(randomUUID());
      await importLegacyProgress(learnerContext(id), null);
    });
    afterAll(async () => {
      for (const table of [
        practiceJourneyAwards,
        practiceCompletedEpisodes,
        practiceFinishReceipts,
        practiceRussianPlans,
      ])
        await getProgressDb().delete(table).where(eq(table.learnerId, id));
      await getProgressDb().delete(learners).where(eq(learners.id, id));
    });

    function finish(plan: CoursePracticePlan) {
      return {
        mode: "core",
        facts: {
          version: 2,
          plan,
          problems: [
            {
              problemId: plan.problemIds[0],
              outcome: "eventually-correct",
              skipped: false,
              validSubmissionCount: 1,
              hintLevelsExposed: [],
              solutionExposed: false,
              checkpoint: null,
            },
          ],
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
  },
);

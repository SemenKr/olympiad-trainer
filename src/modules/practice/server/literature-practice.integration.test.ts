import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getProgressDb } from "./progress-db";
import { practiceCompletedEpisodes } from "./progress-schema";
import { expect, it, vi } from "vitest";
import {
  createTestLearner,
  learnerContext,
} from "../../../test/learner-fixture";
import {
  importLegacyProgress,
  persistFinishContributions,
  readCourseProgress,
  readPracticeJourneyTotal,
  readRecentPracticeEpisodes,
  reserveCoursePractice,
} from "./learner-progress-persistence";
import type { CoursePracticePlan } from "../domain/practice-course";

vi.mock("server-only", () => ({}));
const testUrl = process.env.DATABASE_TEST_URL;

function completedPrefix(plan: CoursePracticePlan) {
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

it.skipIf(!testUrl)(
  "isolates V5 history and reservations while sharing XP and replaying the exact receipt",
  async () => {
    process.env.DATABASE_URL = testUrl;
    const owner = learnerContext(await createTestLearner(randomUUID()));
    await importLegacyProgress(owner, null);

    const session = randomUUID();
    await expect(
      reserveCoursePractice(owner, session, false, "literature"),
    ).rejects.toThrow();
    const plan = await reserveCoursePractice(
      owner,
      session,
      true,
      "literature",
    );
    expect(plan).toMatchObject({ version: 5, subject: "literature" });
    expect(
      await reserveCoursePractice(owner, session, false, "literature"),
    ).toEqual(plan);
    await expect(
      reserveCoursePractice(owner, session, true, "informatics"),
    ).rejects.toThrow();

    const episode = completedPrefix(plan);
    await expect(
      persistFinishContributions(owner, session, [], undefined, episode, 4),
    ).rejects.toThrow();
    const mismatched = completedPrefix(plan);
    mismatched.facts.problems[0].problemId = plan.problemIds[1];
    await expect(
      persistFinishContributions(owner, session, [], undefined, mismatched, 5),
    ).rejects.toThrow();
    const finish = () =>
      persistFinishContributions(owner, session, [], undefined, episode, 5);
    const [receipt, replay] = await Promise.all([finish(), finish()]);
    expect(receipt).toMatchObject({ earnedXp: 10, totalXp: 10 });
    expect(replay).toEqual(receipt);

    for (const subject of ["russian", "informatics"] as const) {
      const otherSession = randomUUID();
      const otherPlan = await reserveCoursePractice(
        owner,
        otherSession,
        true,
        subject,
      );
      await persistFinishContributions(
        owner,
        otherSession,
        [],
        undefined,
        completedPrefix(otherPlan),
        otherPlan.version,
      );
      expect(await readRecentPracticeEpisodes(owner, subject)).toHaveLength(1);
    }
    expect(await finish()).toEqual(receipt);
    expect(await readPracticeJourneyTotal(owner)).toBe(30);
    expect(await readRecentPracticeEpisodes(owner, "literature")).toHaveLength(
      1,
    );
    expect(await readRecentPracticeEpisodes(owner)).toHaveLength(0);
    const progress = await readCourseProgress(owner, "literature");
    expect(progress.skills).toHaveLength(6);
    expect(progress.skills[0]).toMatchObject({
      label: "Понимание текста",
      correct: 1,
      unassisted: 1,
    });
    expect(progress.skills.slice(1).every((skill) => skill.correct === 0)).toBe(
      true,
    );
    for (let index = 0; index < 50; index++) {
      const nextSession = randomUUID();
      const nextPlan = await reserveCoursePractice(
        owner,
        nextSession,
        true,
        "literature",
      );
      await persistFinishContributions(
        owner,
        nextSession,
        [],
        undefined,
        completedPrefix(nextPlan),
        5,
      );
    }
    const pruned = await getProgressDb()
      .select()
      .from(practiceCompletedEpisodes)
      .where(
        and(
          eq(practiceCompletedEpisodes.learnerId, owner.learnerId),
          eq(practiceCompletedEpisodes.sessionId, session),
        ),
      );
    expect(pruned).toHaveLength(0);
    expect(await finish()).toEqual(receipt);
    expect(await readPracticeJourneyTotal(owner)).toBe(530);
    expect(await readRecentPracticeEpisodes(owner, "literature")).toHaveLength(
      10,
    );
    expect(await readRecentPracticeEpisodes(owner, "russian")).toHaveLength(1);
    expect(await readRecentPracticeEpisodes(owner, "informatics")).toHaveLength(
      1,
    );
  },
  30000,
);

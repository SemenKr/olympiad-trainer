import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import {
  createTestLearner,
  learnerContext,
} from "../../../test/learner-fixture";
import {
  practiceCourseContent,
  type CoursePracticePlan,
} from "../domain/practice-course";
import { coursePracticeStartEnabled } from "./russian-practice-admission";
import {
  importLegacyProgress,
  persistFinishContributions,
  readBoundCoursePracticePlan,
  readPracticeJourneyTotal,
  readRecentPracticeEpisodes,
  reserveCoursePractice,
} from "./learner-progress-persistence";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllEnvs());

const testUrl = process.env.DATABASE_TEST_URL;
const variants = [
  { subject: "informatics", other: "literature", baselineSize: 32 },
  { subject: "literature", other: "informatics", baselineSize: 30 },
] as const;

it
  .skipIf(!testUrl)
  .each(
    variants.filter(
      ({ subject, baselineSize }) =>
        practiceCourseContent[subject].bank.length > baselineSize,
    ),
  )(
  "reads and finishes issued $subject V2 plans with issuance closed",
  async ({ subject, other, baselineSize }) => {
    vi.stubEnv("DATABASE_URL", testUrl);
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("INFORMATICS_LEARNING_QUALITY_TEST_ENABLED", undefined);
    const prefix = subject.toUpperCase();
    const gate = `${prefix}_BANK_V2_TEST_ENABLED`;
    vi.stubEnv(`${prefix}_PRACTICE_TEST_ENABLED`, "true");
    vi.stubEnv(gate, undefined);
    vi.stubEnv(`${other.toUpperCase()}_BANK_V2_TEST_ENABLED`, undefined);

    const owner = learnerContext(await createTestLearner(randomUUID()));
    await importLegacyProgress(owner, null);
    const expandedIds = new Set(
      practiceCourseContent[subject].bank
        .slice(baselineSize)
        .map(({ id }) => id as string),
    );
    const bytesFor = (plan: CoursePracticePlan) =>
      JSON.stringify({
        mode: "core",
        facts: {
          version: 2,
          plan,
          problems: plan.problemIds.map((id) => ({
            problemId: id,
            outcome: "eventually-correct",
            skipped: false,
            validSubmissionCount: 1,
            hintLevelsExposed: [],
            solutionExposed: false,
            checkpoint: null,
          })),
        },
      });
    const save = (session: string, plan: CoursePracticePlan, bytes: string) =>
      persistFinishContributions(
        owner,
        session,
        [],
        undefined,
        JSON.parse(bytes),
        plan.version,
      );

    const starterId = randomUUID();
    const starter = await reserveCoursePractice(
      owner,
      starterId,
      true,
      subject,
    );
    expect(starter.problemIds.some((id) => expandedIds.has(id))).toBe(false);
    await save(starterId, starter, bytesFor(starter));

    const heldId = randomUUID();
    const heldPlan = await reserveCoursePractice(owner, heldId, true, subject);
    expect(heldPlan.problemIds.some((id) => expandedIds.has(id))).toBe(false);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_TARGET_ENV", "production");
    expect(coursePracticeStartEnabled(subject)).toBe(true);
    expect(await reserveCoursePractice(owner, heldId, true, subject)).toEqual(
      heldPlan,
    );
    expect(await readRecentPracticeEpisodes(owner, other)).toHaveLength(0);

    for (let finishCount = 1; finishCount < 10; finishCount++) {
      const id = randomUUID();
      const plan = await reserveCoursePractice(owner, id, true, subject);
      const bytes = bytesFor(plan);
      if (!plan.problemIds.some((id) => expandedIds.has(id))) {
        await save(id, plan, bytes);
        continue;
      }

      vi.stubEnv(`${prefix}_PRACTICE_PRODUCTION_PAUSED`, "true");
      await expect(
        reserveCoursePractice(
          owner,
          randomUUID(),
          coursePracticeStartEnabled(subject),
          subject,
        ),
      ).rejects.toThrow("Course Practice start is unavailable.");
      expect(
        await reserveCoursePractice(
          owner,
          id,
          coursePracticeStartEnabled(subject),
          subject,
        ),
      ).toEqual(plan);
      expect(await readBoundCoursePracticePlan(owner, id, subject)).toEqual(
        plan,
      );
      await expect(
        readBoundCoursePracticePlan(owner, id, other),
      ).rejects.toThrow();
      const [award, replay] = await Promise.all([
        save(id, plan, bytes),
        save(id, plan, bytes),
      ]);
      expect(award).toMatchObject({
        earnedXp: 30,
        totalXp: (finishCount + 1) * 30,
      });
      expect(replay).toEqual(award);
      expect(await readPracticeJourneyTotal(owner)).toBe(
        (finishCount + 1) * 30,
      );
      expect(await readRecentPracticeEpisodes(owner, subject)).toHaveLength(
        finishCount + 1,
      );
      expect(await readRecentPracticeEpisodes(owner, other)).toHaveLength(0);
      vi.stubEnv("NODE_ENV", "test");
      vi.stubEnv("VERCEL", undefined);
      vi.stubEnv("VERCEL_ENV", undefined);
      vi.stubEnv("VERCEL_TARGET_ENV", undefined);
      const next = await reserveCoursePractice(
        owner,
        randomUUID(),
        true,
        subject,
      );
      expect(next.problemIds.some((id) => expandedIds.has(id))).toBe(false);
      return;
    }
    throw new Error("No V2 item was issued along the qualifying trajectory.");
  },
);

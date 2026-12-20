import { randomUUID } from "node:crypto";
import { getProgressDb } from "./progress-db";
import { practiceRussianPlans } from "./progress-schema";
import { afterEach, expect, it, vi } from "vitest";
import type { AuthenticatedLearner } from "./learner-auth";
import type { CoursePracticePlan } from "../domain/practice-course";
import type { CompletedPracticeProblemFact } from "../application/completed-practice-episode";
import { composeCoursePracticePlan } from "../application/russian-practice-planner";
import {
  createTestLearner,
  learnerContext,
} from "../../../test/learner-fixture";
import { prepareCoursePractice } from "../../../app/progress/actions";
import {
  readSavedCorePracticeProblems,
  revealPracticeHint,
  submitPracticeAnswer,
} from "../../../app/practice/actions";
import {
  importLegacyProgress,
  persistFinishContributions,
  readPracticeJourneyTotal,
  readRecentPracticeEpisodes,
} from "./learner-progress-persistence";

vi.mock("server-only", () => ({}));
const identity = vi.hoisted(() => ({
  current: undefined as AuthenticatedLearner | undefined,
}));
vi.mock("./learner-identity", () => ({
  resolveLearnerFromCookie: vi.fn(async () => identity.current),
  resolveExpectedLearnerFromCookie: vi.fn(async () => identity.current),
}));

afterEach(() => vi.unstubAllEnvs());

const testUrl = process.env.DATABASE_TEST_URL;
const routes = [
  {
    subject: "russian",
    problemIds: ["ru5-06", "ru5-08", "ru5-10"],
    ordinaryStarter: ["ru5-01", "ru5-06", "ru5-11"],
    answers: [["a"], ["c"], ["d"]],
    wrong: ["b"],
    outside: "ru5-07",
  },
  {
    subject: "informatics",
    problemIds: ["inf5-07", "inf5-08", "inf5-11"],
    ordinaryStarter: ["inf5-01", "inf5-07", "inf5-13"],
    answers: ["12", "7", "5"],
    wrong: "10",
    outside: "inf5-09",
  },
  {
    subject: "literature",
    problemIds: ["lit5-03", "lit5-06", "lit5-29"],
    ordinaryStarter: ["lit5-04", "lit5-16", "lit5-01"],
    answers: [["c"], ["d"], ["a"]],
    wrong: ["b"],
    outside: "lit5-04",
  },
] as const;

it.skipIf(!testUrl).each(routes)(
  "issues, grades and resumes the supervised $subject sequence through the existing course reservation",
  async ({ subject, problemIds, ordinaryStarter, answers, wrong, outside }) => {
    vi.stubEnv("DATABASE_URL", testUrl);
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("VERCEL_TARGET_ENV", undefined);
    const prefix = subject.toUpperCase();
    const course = `${prefix}_PRACTICE_TEST_ENABLED`;
    const bank = `${prefix}_BANK_V2_TEST_ENABLED`;
    vi.stubEnv(course, undefined);
    vi.stubEnv(bank, "true");
    const owner = learnerContext(await createTestLearner(randomUUID()));
    identity.current = owner;
    const expected = {
      learnerId: owner.learnerId,
      generation: owner.generation.toString(),
    };
    await importLegacyProgress(owner, null);

    const sessionId = randomUUID();
    await expect(
      prepareCoursePractice(sessionId, expected, subject, true),
    ).rejects.toThrow("Course Practice start is unavailable");
    vi.stubEnv(course, "true");
    if (subject !== "russian") {
      vi.stubEnv(bank, undefined);
      await expect(
        prepareCoursePractice(sessionId, expected, subject, true),
      ).rejects.toThrow("Supervised Practice start is unavailable");
      vi.stubEnv(bank, "true");
    }

    const ordinary = await prepareCoursePractice(
      randomUUID(),
      expected,
      subject,
    );
    expect(ordinary.plan.problemIds).toEqual(ordinaryStarter);
    const { plan, problems } = await prepareCoursePractice(
      sessionId,
      expected,
      subject,
      true,
    );
    expect(plan.problemIds).toEqual(problemIds);
    expect(problems.map(({ problemId }) => problemId)).toEqual(problemIds);
    expect(JSON.stringify(problems)).not.toMatch(
      /expectedAnswer|expectedOptionIds/,
    );
    await expect(
      submitPracticeAnswer(outside, wrong, sessionId),
    ).rejects.toThrow("Problem is outside this Practice session");

    const [first, second, target] = problems;
    await expect(
      submitPracticeAnswer(first.problemId, answers[0], sessionId),
    ).resolves.toMatchObject({ status: "correct" });
    await expect(
      submitPracticeAnswer(second.problemId, wrong, sessionId),
    ).resolves.toMatchObject({ status: "incorrect" });
    await expect(
      revealPracticeHint(second.problemId, second.hints[0].hintId, sessionId),
    ).resolves.toMatchObject({
      hintId: second.hints[0].hintId,
    });
    await expect(
      submitPracticeAnswer(second.problemId, answers[1], sessionId),
    ).resolves.toMatchObject({ status: "correct" });

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_TARGET_ENV", "preview");
    vi.stubEnv(course, undefined);
    vi.stubEnv(bank, undefined);
    const pilot = `${prefix}_SUPERVISED_HOSTED_ADMISSION`;
    vi.stubEnv(pilot, "preview");
    const pilotSession = randomUUID();
    await expect(
      prepareCoursePractice(pilotSession, expected, subject),
    ).rejects.toThrow("Course Practice start is unavailable");
    await expect(
      prepareCoursePractice(pilotSession, expected, subject, true),
    ).resolves.toMatchObject({ plan: { problemIds } });
    vi.stubEnv(pilot, undefined);
    await expect(
      prepareCoursePractice(randomUUID(), expected, subject, true),
    ).rejects.toThrow("Course Practice start is unavailable");
    await expect(
      prepareCoursePractice(pilotSession, expected, subject, true),
    ).resolves.toMatchObject({ plan: { problemIds } });
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("VERCEL_TARGET_ENV", undefined);
    await expect(
      prepareCoursePractice(sessionId, expected, subject),
    ).resolves.toEqual({ plan, problems });
    await expect(
      prepareCoursePractice(randomUUID(), expected, subject, true),
    ).rejects.toThrow("Course Practice start is unavailable");
    await expect(
      readSavedCorePracticeProblems(plan, sessionId),
    ).resolves.toEqual(problems);
    identity.current = learnerContext(await createTestLearner(randomUUID()));
    await expect(
      readSavedCorePracticeProblems(plan, sessionId),
    ).rejects.toThrow("Course Practice is unavailable");
    identity.current = owner;
    await expect(
      submitPracticeAnswer(target.problemId, answers[2], sessionId),
    ).resolves.toMatchObject({ status: "correct" });
    const facts = problemIds.map(
      (problemId, index): CompletedPracticeProblemFact => ({
        problemId,
        outcome: "eventually-correct",
        skipped: false,
        validSubmissionCount: index === 1 ? 2 : 1,
        hintLevelsExposed: index === 1 ? ["focus"] : [],
        solutionExposed: false,
        checkpoint: null,
      }),
    );
    const finish = (
      session: string,
      plan: CoursePracticePlan,
      problems: readonly CompletedPracticeProblemFact[],
    ) =>
      persistFinishContributions(
        owner,
        session,
        [],
        undefined,
        { mode: "core", facts: { version: 2, plan, problems } },
        plan.version,
      );
    const [firstAck, replay] = await Promise.all([
      finish(sessionId, plan, facts),
      finish(sessionId, plan, facts),
    ]);
    expect(firstAck?.earnedXp).toBe(25);
    expect(replay).toEqual(firstAck);
    expect(await readPracticeJourneyTotal(owner)).toBe(25);
    expect(await readRecentPracticeEpisodes(owner, subject)).toMatchObject([
      {
        problems: problems.map((problem, index) => ({
          problemTitle: problem.title,
          outcome: "eventually-correct",
          validSubmissionCount: facts[index].validSubmissionCount,
          hintLevelsExposed: facts[index].hintLevelsExposed,
        })),
      },
    ]);
    await expect(
      readSavedCorePracticeProblems(plan, sessionId),
    ).resolves.toEqual(problems);

    vi.stubEnv(course, "true");
    vi.stubEnv(bank, "true");
    const ordinarySession = randomUUID();
    const starter = await prepareCoursePractice(
      ordinarySession,
      expected,
      subject,
    );
    expect(starter.plan.problemIds).toEqual(ordinaryStarter);

    const ordinaryFacts = starter.plan.problemIds.map(
      (problemId): CompletedPracticeProblemFact => ({
        problemId,
        outcome: "incorrect-only",
        skipped: false,
        validSubmissionCount: 1,
        hintLevelsExposed: [],
        solutionExposed: false,
        checkpoint: null,
      }),
    );
    await finish(ordinarySession, starter.plan, ordinaryFacts);
    const next = await prepareCoursePractice(randomUUID(), expected, subject);
    expect(next.plan.problemIds).not.toEqual(ordinaryStarter);
    expect(next.plan).toEqual(
      composeCoursePracticePlan(
        subject,
        [ordinaryFacts, facts],
        2,
        subject === "informatics" ? { possiblySeenTargetIds: [] } : undefined,
        true,
      ),
    );
  },
);

it.skipIf(!testUrl)(
  "reads and finishes an issued LT18 V5 plan after the pilot closes",
  async () => {
    vi.stubEnv("DATABASE_URL", testUrl);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_TARGET_ENV", "preview");
    vi.stubEnv("LITERATURE_SUPERVISED_HOSTED_ADMISSION", undefined);
    vi.stubEnv("LITERATURE_PRACTICE_HOSTED_ADMISSION", undefined);
    const owner = learnerContext(await createTestLearner(randomUUID()));
    identity.current = owner;
    await importLegacyProgress(owner, null);
    const sessionId = randomUUID();
    const plan = {
      version: 5,
      grade: 5,
      subject: "literature",
      policy: 1,
      problemIds: ["lit5-18", "lit5-06", "lit5-29"],
    } as const;
    await getProgressDb()
      .insert(practiceRussianPlans)
      .values({ learnerId: owner.learnerId, sessionId, plan });
    expect(
      (await readSavedCorePracticeProblems(plan, sessionId)).map(
        ({ problemId }) => problemId,
      ),
    ).toEqual(plan.problemIds);
    await expect(
      submitPracticeAnswer("lit5-18", ["a", "c"], sessionId),
    ).resolves.toMatchObject({ status: "correct" });
    const episode = {
      mode: "core",
      facts: {
        version: 2,
        plan,
        problems: [
          {
            problemId: "lit5-18",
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
    const finish = () =>
      persistFinishContributions(owner, sessionId, [], undefined, episode, 5);
    const award = await finish();
    if (!award) throw new Error("Expected the first Finish award.");

    expect(award.earnedXp).toBeGreaterThan(0);
    expect(await finish()).toEqual(award);
    expect(await readPracticeJourneyTotal(owner)).toBe(award.earnedXp);
    expect(await readRecentPracticeEpisodes(owner, "literature")).toHaveLength(
      1,
    );
  },
);

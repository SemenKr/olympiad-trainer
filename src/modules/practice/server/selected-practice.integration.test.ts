import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import {
  createTestLearner,
  learnerContext,
} from "../../../test/learner-fixture";
import {
  revealPracticeHint,
  revealPracticeSolution,
  revealPracticeSolutionAfterSuccess,
  submitPracticeAnswer,
} from "../../../app/practice/actions";
import { getProblemDefinition } from "./problem-catalog";
import { resolveLearnerFromCookie } from "./learner-identity";
import type {
  CompletedPracticeProblemFact,
  SelectedPracticePlan,
} from "../application/completed-practice-episode";
import {
  importLegacyProgress,
  persistFinishContributions,
  readAdaptiveCorePlan,
  readBoundCoursePracticePlan,
  readCatalogCompletion,
  readCourseProgress,
  readRecentPracticeEpisodes,
  reserveCoursePractice,
} from "./learner-progress-persistence";
import { canStartCatalogTask, readTaskCatalog } from "./task-catalog";

vi.mock("server-only", () => ({}));
vi.mock("./learner-identity", () => ({ resolveLearnerFromCookie: vi.fn() }));
vi.mock("../../simulation/server/assistance-guard", () => ({
  requireSimulationAssistanceAllowed: vi.fn(async () => {}),
}));
afterEach(() => vi.unstubAllEnvs());

const url = process.env.DATABASE_TEST_URL;

function finishEpisode(
  plan: SelectedPracticePlan,
  changes: Partial<CompletedPracticeProblemFact> = {},
) {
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
          ...changes,
        },
      ],
    },
  };
}

it.skipIf(!url).each([
  ["mathematics", "coinciding-seats"],
  ["russian", "ru5-60"],
  ["informatics", "inf5-150"],
  ["literature", "lit5-101"],
] as const)(
  "binds selected %s and keeps repeat awards and recommendation evidence separate",
  async (subject, problem) => {
    vi.stubEnv("DATABASE_URL", url);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERCEL_TARGET_ENV", "production");
    const owner = learnerContext(await createTestLearner(randomUUID()));
    vi.mocked(resolveLearnerFromCookie).mockResolvedValue(owner);
    const other = learnerContext(await createTestLearner(randomUUID()));
    await importLegacyProgress(owner, null);
    await importLegacyProgress(other, null);
    const priorProgress =
      subject === "mathematics"
        ? await readAdaptiveCorePlan(owner, 3)
        : await readCourseProgress(owner, subject);
    const replacement = readTaskCatalog(subject).find(
      ({ id }) => id !== problem,
    )!.id;
    const id = randomUUID();
    const otherId = randomUUID();
    const reserve = (session: string, task: string) =>
      reserveCoursePractice(
        owner,
        session,
        canStartCatalogTask(subject),
        subject,
        undefined,
        task,
      );
    const plan = await reserve(id, problem);
    await expect(reserve(id, replacement)).rejects.toThrow();
    await expect(
      readBoundCoursePracticePlan(other, id, subject),
    ).rejects.toThrow();
    const replacementPlan = { ...plan, problemIds: [replacement] } as const;
    await expect(
      persistFinishContributions(
        owner,
        id,
        [],
        undefined,
        finishEpisode(replacementPlan),
        6,
      ),
    ).rejects.toThrow();
    await expect(
      persistFinishContributions(
        owner,
        id,
        [],
        undefined,
        finishEpisode(plan),
        2,
      ),
    ).rejects.toThrow();
    await expect(
      persistFinishContributions(
        owner,
        randomUUID(),
        [],
        undefined,
        finishEpisode(plan),
        6,
      ),
    ).rejects.toThrow();
    expect(
      await reserveCoursePractice(
        owner,
        id,
        false,
        subject,
        undefined,
        problem,
      ),
    ).toEqual(plan);
    await expect(
      reserveCoursePractice(owner, otherId, false, subject, undefined, problem),
    ).rejects.toThrow();
    const item = getProblemDefinition(problem);
    const correctAnswer =
      item.assessment.kind === "nonnegative-integer"
        ? item.assessment.expectedAnswer
        : item.assessment.expectedOptionIds;
    const explanationAnswer =
      typeof correctAnswer === "string"
        ? correctAnswer
        : JSON.stringify(correctAnswer);
    const finish = (sessionId: string, value = finishEpisode(plan)) =>
      persistFinishContributions(owner, sessionId, [], undefined, value, 6);
    await expect(finish(id)).rejects.toThrow("server activity");
    await expect(
      revealPracticeSolution(problem, item.solution.id, id),
    ).rejects.toThrow();
    await expect(
      revealPracticeSolutionAfterSuccess(
        problem,
        item.solution.id,
        explanationAnswer,
        id,
      ),
    ).rejects.toThrow();
    expect(
      await submitPracticeAnswer(problem, correctAnswer, id),
    ).toMatchObject({ status: "correct" });
    await expect(
      revealPracticeSolutionAfterSuccess(problem, item.solution.id, "", id),
    ).rejects.toThrow();
    await expect(
      revealPracticeSolutionAfterSuccess(
        problem,
        item.solution.id,
        explanationAnswer,
        id,
      ),
    ).resolves.toMatchObject({ solutionId: item.solution.id });
    const fabricated = finishEpisode(plan);
    fabricated.facts.problems[0].validSubmissionCount = 2;
    await expect(finish(id, fabricated)).rejects.toThrow("server activity");
    const [, award, replay] = await Promise.all([
      reserve(otherId, problem),
      persistFinishContributions(
        owner,
        id,
        [],
        undefined,
        finishEpisode(plan),
        6,
      ),
      persistFinishContributions(
        owner,
        id,
        [],
        undefined,
        finishEpisode(plan),
        6,
      ),
    ]);
    expect(award).toMatchObject({ earnedXp: 10, totalXp: 10 });
    expect(replay).toEqual(award);
    expect(await readBoundCoursePracticePlan(owner, id, subject)).toEqual(plan);
    expect(
      await submitPracticeAnswer(problem, correctAnswer, otherId),
    ).toMatchObject({ status: "correct" });
    expect(
      await persistFinishContributions(
        owner,
        otherId,
        [],
        undefined,
        finishEpisode(plan),
        6,
      ),
    ).toMatchObject({ earnedXp: 0, totalXp: 10 });
    expect(await readCatalogCompletion(owner, subject)).toEqual({
      solvedIds: [problem],
    });
    expect(await readRecentPracticeEpisodes(owner, subject)).toMatchObject([
      { selfSelected: true },
      { selfSelected: true },
    ]);
    expect(
      subject === "mathematics"
        ? await readAdaptiveCorePlan(owner, 3)
        : await readCourseProgress(owner, subject),
    ).toEqual(priorProgress);
  },
);

it.skipIf(!url)(
  "records only verified attempts and pre-answer help, and allows a clean skip",
  async () => {
    vi.stubEnv("DATABASE_URL", url);
    const owner = learnerContext(await createTestLearner(randomUUID()));
    vi.mocked(resolveLearnerFromCookie).mockResolvedValue(owner);
    await importLegacyProgress(owner, null);
    const task = getProblemDefinition("coinciding-seats");
    const sessionId = randomUUID();
    const plan = await reserveCoursePractice(
      owner,
      sessionId,
      true,
      "mathematics",
      undefined,
      task.id,
    );
    const finish = (id: string, facts: ReturnType<typeof finishEpisode>) =>
      persistFinishContributions(owner, id, [], undefined, facts, 6);
    await expect(submitPracticeAnswer(task.id, "", sessionId)).resolves.toEqual(
      { status: "invalid" },
    );
    await expect(
      finish(sessionId, finishEpisode(plan, { outcome: "incorrect-only" })),
    ).rejects.toThrow("server activity");
    await expect(
      submitPracticeAnswer(task.id, "0", sessionId),
    ).resolves.toMatchObject({ status: "incorrect" });
    await expect(finish(sessionId, finishEpisode(plan))).rejects.toThrow(
      "server activity",
    );
    await expect(
      revealPracticeHint(task.id, task.hints[1].id, sessionId),
    ).rejects.toThrow();
    for (const hint of task.hints)
      await revealPracticeHint(task.id, hint.id, sessionId);
    await expect(
      revealPracticeSolution(task.id, task.solution.id, sessionId),
    ).resolves.toMatchObject({ solutionId: task.solution.id });
    await expect(
      submitPracticeAnswer(task.id, "17", sessionId),
    ).rejects.toThrow("Restore the recorded solution");
    await revealPracticeSolution(task.id, task.solution.id, sessionId);
    await expect(
      submitPracticeAnswer(task.id, "17", sessionId, true),
    ).resolves.toMatchObject({ status: "correct" });
    await expect(finish(sessionId, finishEpisode(plan))).rejects.toThrow(
      "server activity",
    );
    await expect(
      finish(
        sessionId,
        finishEpisode(plan, {
          validSubmissionCount: 2,
          hintLevelsExposed: task.hints.map(({ level }) => level),
          solutionExposed: true,
        }),
      ),
    ).resolves.toMatchObject({ earnedXp: 0 });
    expect(await readCatalogCompletion(owner, "mathematics")).toEqual({
      solvedIds: [],
    });

    const skipId = randomUUID();
    await reserveCoursePractice(
      owner,
      skipId,
      true,
      "mathematics",
      undefined,
      task.id,
    );
    await expect(
      finish(
        skipId,
        finishEpisode(plan, {
          validSubmissionCount: 0,
          skipped: true,
          outcome: "no-valid-submissions",
        }),
      ),
    ).resolves.toMatchObject({ earnedXp: 0, totalXp: 0 });

    const hintedId = randomUUID();
    await reserveCoursePractice(
      owner,
      hintedId,
      true,
      "mathematics",
      undefined,
      task.id,
    );
    await revealPracticeHint(task.id, task.hints[0].id, hintedId);
    await expect(
      submitPracticeAnswer(task.id, "17", hintedId),
    ).resolves.toMatchObject({
      status: "correct",
    });
    await revealPracticeSolutionAfterSuccess(
      task.id,
      task.solution.id,
      "17",
      hintedId,
    );
    // A stale client snapshot can omit a server-observed hint. It still pays 5.
    await expect(finish(hintedId, finishEpisode(plan))).resolves.toMatchObject({
      earnedXp: 5,
      totalXp: 5,
    });
  },
);

it.skipIf(!url)(
  "awards one upgrade across concurrent selected Finishes after an assisted core solve",
  async () => {
    vi.stubEnv("DATABASE_URL", url);
    const owner = learnerContext(await createTestLearner(randomUUID()));
    vi.mocked(resolveLearnerFromCookie).mockResolvedValue(owner);
    await importLegacyProgress(owner, null);
    const task = getProblemDefinition("coinciding-seats");
    const first = await persistFinishContributions(
      owner,
      randomUUID(),
      [],
      undefined,
      {
        mode: "core",
        facts: {
          version: 2,
          plan: {
            version: 1,
            problemIds: [
              "coinciding-seats",
              "guaranteed-sock-pair",
              "table-impossible-sums",
            ],
          },
          problems: [
            {
              problemId: task.id,
              outcome: "eventually-correct",
              validSubmissionCount: 1,
              skipped: false,
              hintLevelsExposed: ["focus"],
              solutionExposed: false,
              checkpoint: null,
            },
          ],
        },
      },
      2,
    );
    expect(first).toMatchObject({ earnedXp: 5, totalXp: 5 });

    const selected = await Promise.all(
      [randomUUID(), randomUUID()].map(async (id) => {
        const plan = await reserveCoursePractice(
          owner,
          id,
          true,
          "mathematics",
          undefined,
          task.id,
        );
        expect(await submitPracticeAnswer(task.id, "0", id)).toMatchObject({
          status: "incorrect",
        });
        expect(await submitPracticeAnswer(task.id, "17", id)).toMatchObject({
          status: "correct",
        });
        return () =>
          persistFinishContributions(
            owner,
            id,
            [],
            undefined,
            finishEpisode(plan, { validSubmissionCount: 2 }),
            6,
          );
      }),
    );
    const awards = await Promise.all(selected.map((finish) => finish()));
    expect(awards.map((award) => award?.earnedXp).sort()).toEqual([0, 5]);
    expect(awards.map((award) => award?.totalXp)).toEqual([10, 10]);
    expect(await Promise.all(selected.map((finish) => finish()))).toEqual(
      awards,
    );
  },
);

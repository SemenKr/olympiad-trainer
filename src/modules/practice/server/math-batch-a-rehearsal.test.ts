import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../ui/practice-session", () => ({
  PracticeSession: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("Not Found");
  },
}));

import PackPracticePage from "../../../app/practice/pack/page";
import {
  revealPracticeHint,
  revealPracticeSolution,
  submitPracticeAnswer,
} from "../../../app/practice/actions";
import {
  ALL_PRACTICE_PACKS,
  PRACTICE_PACKS,
  validateCorePracticePlan,
} from "../application/completed-practice-episode";
import { MATH_BATCH_A_PACKS } from "../application/math-batch-a-packs";
import {
  getLearnerSafePackProblems,
  PRACTICE_PROBLEM_DEFINITIONS,
} from "./problem-catalog";
import { MATH_BATCH_A_PROBLEMS } from "./math-batch-a-problems";
import { validatePracticeContent } from "./content-validation";
import baseline from "./content-identities.json";

const dossier = readFileSync(
  new URL(
    "../../../../docs/02-research/grade5-math-v2-batch-a.md",
    import.meta.url,
  ),
  "utf8",
);
const cards = readFileSync(
  new URL(
    "../../../../docs/02-research/grade5-math-v2-batch-a-cards.md",
    import.meta.url,
  ),
  "utf8",
);
const answerKeys = [
  245, 80, 66, 7, 51, 8, 50, 5, 59, 29, 4, 2, 1, 2, 6, 3, 2, 1,
];

function renderPack(pack: string) {
  return PackPracticePage({ searchParams: Promise.resolve({ pack }) });
}

describe("Grade 5 Mathematics Batch A local rehearsal", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("MATH_BATCH_A_TEST_ENABLED", "true");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("validates the Pack inventory and retains all public identities and Core eligibility", () => {
    expect(MATH_BATCH_A_PROBLEMS.map(({ id }) => id)).toEqual(
      MATH_BATCH_A_PACKS.flatMap(({ problemIds }) => problemIds),
    );
    expect(
      validatePracticeContent(
        [...PRACTICE_PROBLEM_DEFINITIONS, ...MATH_BATCH_A_PROBLEMS],
        ALL_PRACTICE_PACKS,
        baseline,
      ),
    ).toEqual([]);
    expect(PRACTICE_PACKS).toHaveLength(32);
    expect(
      validateCorePracticePlan({
        version: 2,
        problemIds: MATH_BATCH_A_PACKS[0].problemIds,
      }),
    ).toBeNull();
  });

  it.each(MATH_BATCH_A_PACKS)(
    "renders $id through the Pack page",
    async (pack) => {
      const page = await renderPack(pack.id);
      expect(page.props.startMode).toBe("pack");
      expect(page.props.startPackId).toBe(pack.id);
      expect(
        page.props.packs[pack.id].map(
          ({ problemId }: { problemId: string }) => problemId,
        ),
      ).toEqual(pack.problemIds);
    },
  );

  it.each(
    MATH_BATCH_A_PROBLEMS.map((problem, index) => ({
      problem,
      id: problem.id,
      key: String(answerKeys[index]),
    })),
  )(
    "preserves the card and grades $id using its numeric answer reader",
    async ({ problem, id, key }) => {
      const cardNumber = id.slice(-2);
      const card = cards
        .split(`## MA${cardNumber} · `)[1]
        .split("\n## ")[0]
        .trim();
      expect(card).toBe(`${problem.title}\n\n${problem.statement}`);
      const notes = dossier
        .split(`### MA${cardNumber} · `)[1]
        .split("\n### ")[0];
      expect(notes).toContain(`**Ключ.** ${key}.`);
      expect(notes).toContain(`**Решение.** ${problem.solution.text}`);
      const packs = getLearnerSafePackProblems();
      const presented = Object.values(packs)
        .flat()
        .find(({ problemId }) => problemId === id);
      expect(presented).toMatchObject({
        title: problem.title,
        statement: problem.statement,
        response: { kind: "short-numeric" },
      });
      const serialized = JSON.stringify(presented);
      expect(serialized).not.toMatch(/expectedAnswer|rightsNote|dossierPath/);
      expect(serialized).not.toContain(problem.solution.text);
      for (const [index, hint] of problem.hints.entries()) {
        expect(notes).toContain(`${index + 1}. ${hint.text}`);
        expect(serialized).not.toContain(hint.text);
        await expect(revealPracticeHint(id, hint.id)).resolves.toMatchObject({
          level: hint.level,
          text: hint.text,
        });
      }
      await expect(
        revealPracticeSolution(id, problem.solution.id),
      ).resolves.toMatchObject({
        text: problem.solution.text,
      });
      await expect(submitPracticeAnswer(id, ` 0${key} `)).resolves.toEqual({
        status: "correct",
        normalizedAnswer: key,
      });
      await expect(submitPracticeAnswer(id, "0")).resolves.toEqual({
        status: "incorrect",
        normalizedAnswer: "0",
      });
      await expect(submitPracticeAnswer(id, "1/2")).resolves.toEqual({
        status: "invalid",
      });
    },
  );

  it.each([
    ["MATH_BATCH_A_TEST_ENABLED", undefined],
    ["NODE_ENV", "production"],
    ["VERCEL", "1"],
    ["VERCEL_ENV", "preview"],
    ["VERCEL_TARGET_ENV", "production"],
  ])(
    "closes routes, answers and assistance when %s is %s",
    async (name, value) => {
      vi.stubEnv(name, value);
      const [pack] = MATH_BATCH_A_PACKS;
      const [problem] = MATH_BATCH_A_PROBLEMS;
      expect(Object.keys(getLearnerSafePackProblems())).toHaveLength(32);
      await expect(renderPack(pack.id)).rejects.toThrow("Not Found");
      await expect(submitPracticeAnswer(problem.id, "245")).rejects.toThrow(
        "Mathematics rehearsal is unavailable.",
      );
      await expect(
        revealPracticeHint(problem.id, problem.hints[0].id),
      ).rejects.toThrow("Mathematics rehearsal is unavailable.");
      await expect(
        revealPracticeSolution(problem.id, problem.solution.id),
      ).rejects.toThrow("Mathematics rehearsal is unavailable.");
      const historical = await renderPack("pack-u");
      expect(historical.props.startPackId).toBe("pack-u");
    },
  );
});

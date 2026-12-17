import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { RUSSIAN_REHEARSAL_BANK } from "../domain/practice-course";
import { checkNonnegativeIntegerAnswer } from "../domain/numeric-answer";
import { checkMultipleChoiceSetAnswer } from "../domain/multiple-choice-set-answer";
import {
  getLearnerSafePracticeProblem,
  ALL_PRACTICE_PROBLEM_DEFINITIONS,
} from "./problem-catalog";
import { RUSSIAN_PROBLEMS } from "./russian-problems";
import { validatePracticeContent } from "./content-validation";
import { PRACTICE_PACKS } from "../application/completed-practice-episode";
import baseline from "./content-identities.json";

const expectedKeys = [
  "1",
  "ab",
  "c",
  "3",
  "d",
  "a",
  "bd",
  "c",
  "b",
  "d",
  "acd",
  "c",
  "ab",
  "b",
  "bc",
  "b",
  "c",
  "cd",
  "ad",
  "3",
  "a",
  "c",
  "2",
  "c",
  "b",
  "b",
  "b",
  "3",
  "ab",
  "ab",
  "ac",
  "c",
  "ac",
  "d",
  "ad",
  "b",
  "3",
  "ac",
  "bd",
  "bcd",
  "ac",
  "c",
  "b",
  "ad",
  "2",
  "bde",
  "ac",
  "a",
  "bd",
  "ac",
  "bd",
  "c",
  "bc",
  "ad",
  "bc",
  "ad",
  "bd",
  "c",
  "ad",
  "be",
];

describe("Grade 5 Russian training content", () => {
  it("registers the established and rehearsal tasks with stable identities and safe answer shells", () => {
    expect(
      validatePracticeContent(
        ALL_PRACTICE_PROBLEM_DEFINITIONS,
        PRACTICE_PACKS,
        baseline,
      ),
    ).toEqual([]);
    expect(RUSSIAN_PROBLEMS).toHaveLength(60);
    expect(RUSSIAN_PROBLEMS.map(({ id }) => id)).toEqual(
      RUSSIAN_REHEARSAL_BANK.map(({ id }) => id),
    );
    const sections = readFileSync(
      "docs/02-research/grade5-russian-practice-bank.md",
      "utf8",
    )
      .split(/^### (?=\d\d\. )/m)
      .slice(1);
    expect(sections).toHaveLength(RUSSIAN_REHEARSAL_BANK.length);
    RUSSIAN_PROBLEMS.forEach((problem, index) => {
      const section = sections[index];
      expect(problem).toMatchObject({
        grade: 5,
        subject: "russian",
        provenance: { kind: "original" },
      });
      expect(
        section.startsWith(problem.id.slice(-2) + ". " + problem.title),
      ).toBe(true);
      const printed = section.match(
        /^\*\*(?:Ответ\.\*\* )?([АБВГД0-9, ]+)(?: \(БАВ\))?\./m,
      )?.[1];
      expect(printed, problem.id).toBeDefined();
      const key = printed
        ?.replace(/[, ]/g, "")
        .replace(/[АБВГД]/g, (letter) => "abcde"["АБВГД".indexOf(letter)]);
      expect(key, problem.id).toBe(expectedKeys[index]);
      expect(problem.hints).toHaveLength(3);
      expect(section).toContain(problem.statement);
      if (problem.assessment.kind === "multiple-choice-set") {
        for (const option of problem.assessment.options)
          expect(section).toContain(option.label);
      }
      expect(section).toContain(problem.solution.text);
      for (const hint of problem.hints) expect(section).toContain(hint.text);
      const safe = getLearnerSafePracticeProblem(problem.id);
      expect(safe.hints.every((hint) => !("text" in hint))).toBe(true);
      expect(safe.solution).not.toHaveProperty("text");
      expect(safe.response).not.toHaveProperty("expectedAnswer");
      expect(safe.response).not.toHaveProperty("expectedOptionIds");
    });
  });

  it.each(
    RUSSIAN_PROBLEMS.map(
      (problem, index) =>
        [problem.id, problem.assessment, expectedKeys[index]] as const,
    ),
  )(
    "checks the expected answer for %s and rejects malformed responses",
    (id, assessment, key) => {
      if (assessment.kind === "nonnegative-integer") {
        expect([
          "ru5-01",
          "ru5-04",
          "ru5-20",
          "ru5-23",
          "ru5-37",
          "ru5-45",
        ]).toContain(id);
        expect(
          checkNonnegativeIntegerAnswer(` 00${key} `, assessment.expectedAnswer)
            .status,
        ).toBe("correct");
        expect(
          checkNonnegativeIntegerAnswer("123", assessment.expectedAnswer)
            .status,
        ).toBe("incorrect");
        expect(
          checkNonnegativeIntegerAnswer("1,5", assessment.expectedAnswer)
            .status,
        ).toBe("invalid");
        return;
      }
      const known = assessment.options.map((option) => option.id);
      const assess = (value: unknown) =>
        checkMultipleChoiceSetAnswer(value, known, assessment.expectedOptionIds)
          .status;
      expect(assess(key.split("").reverse())).toBe("correct");
      expect(assess([known.find((id) => !key.includes(id))!])).toBe(
        "incorrect",
      );
      expect(assess([])).toBe("invalid");
      expect(assess(["unknown-option"])).toBe("invalid");
      expect(assess([key[0], key[0]])).toBe("invalid");
    },
  );
});

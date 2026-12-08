import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { INFORMATICS_BANK } from "../domain/practice-course";
import {
  getLearnerSafePracticeProblem,
  PRACTICE_PROBLEM_DEFINITIONS,
} from "./problem-catalog";
import { INFORMATICS_PROBLEMS } from "./informatics-problems";

// Independent solver's keys, kept separately from the authored catalog.
const keys =
  "c 12 4 3 8 35 12 7 13 9 5 7 b 3 16 3 a 1 3 a 5 c a b 4 9 3 2 3 4".split(" ");

describe("approved Informatics content", () => {
  it("matches the dossier, independent keys and order for every task", () => {
    const rows = readFileSync(
      "docs/02-research/grade5-informatics-practice-bank.md",
      "utf8",
    )
      .split("\n")
      .filter((line) => /^\|\d\d\|/.test(line));
    expect(rows).toHaveLength(30);
    expect(INFORMATICS_PROBLEMS.map((p) => p.id)).toEqual(
      INFORMATICS_BANK.map((p) => p.id),
    );
    expect(INFORMATICS_PROBLEMS).toHaveLength(rows.length);
    for (const [index, p] of INFORMATICS_PROBLEMS.entries()) {
      const [, number, statement, hints, solution] = rows[index].split("|");
      expect(p.id).toBe(`inf5-${number}`);
      expect(p).toMatchObject({
        grade: 5,
        subject: "informatics",
        provenance: {
          kind: "original",
          subject: "informatics",
          dossierPath: "docs/02-research/grade5-informatics-practice-bank.md",
        },
      });
      const [prompt, options] = statement.split(" Варианты — ");
      expect(p.statement).toBe(prompt);
      expect(p.hints.map((h) => h.text)).toEqual(hints.split(" → "));
      expect(p.solution.text).toBe(solution.slice(solution.indexOf(". ") + 2));
      const assessment = p.assessment;
      if (assessment.kind === "multiple-choice-set") {
        expect(assessment.expectedOptionIds).toEqual([keys[index]]);
        expect(assessment.options.map((o) => o.label)).toEqual(
          options.slice(0, -1).split(/[,;] /),
        );
        expect(assessment.options.map((o) => o.id)).toEqual(
          "abcd".slice(0, assessment.options.length).split(""),
        );
      } else {
        expect(options).toBeUndefined();
        expect(assessment.expectedAnswer).toBe(keys[index]);
      }
      expect(
        PRACTICE_PROBLEM_DEFINITIONS.some((item) => item.id === p.id),
      ).toBe(false);
      const shell = getLearnerSafePracticeProblem(p.id);
      expect(shell.response).not.toHaveProperty("expectedAnswer");
      expect(shell.response).not.toHaveProperty("expectedOptionIds");
      expect(shell.solution).not.toHaveProperty("text");
      expect(shell.hints.every((h) => !("text" in h))).toBe(true);
    }
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { checkMultipleChoiceSetAnswer } from "../domain/multiple-choice-set-answer";
import { INFORMATICS_BANK } from "../domain/practice-course";
import {
  getLearnerSafePracticeProblem,
  PRACTICE_PROBLEM_DEFINITIONS,
  type ProblemDefinition,
} from "./problem-catalog";
import { INFORMATICS_PROBLEMS } from "./informatics-problems";

// Independent solver's keys, kept separately from the authored catalog.
const baseKeys =
  "c 12 4 3 8 35 12 7 13 9 5 7 b 3 16 3 a 1 3 a 5 c a b 4 9 3 2 3 4 a 5".split(
    " ",
  );

// Reviewed exact-set keys, expressed in option order, and the option counts.
const v2OptionKeys: Record<
  number,
  readonly [key: string, optionCount: number]
> = {
  38: ["abd", 6],
  41: ["bde", 5],
  44: ["acde", 5],
  53: ["a", 4],
  58: ["abd", 4],
  63: ["cd", 4],
  64: ["b", 4],
  68: ["ace", 5],
  70: ["acf", 7],
  71: ["ac", 4],
  72: ["bd", 4],
  73: ["a", 4],
  74: ["ab", 4],
  75: ["d", 4],
  77: ["acd", 6],
  78: ["abc", 5],
  80: ["ab", 6],
  84: ["bc", 4],
  85: ["abc", 4],
  87: ["ab", 4],
  88: ["bc", 5],
  91: ["acd", 4],
  92: ["ac", 4],
  93: ["bc", 3],
  94: ["ad", 4],
  95: ["abc", 5],
  98: ["bd", 4],
  99: ["acd", 4],
  104: ["abcf", 6],
  109: ["d", 5],
  112: ["ac", 4],
  114: ["bc", 4],
  117: ["bc", 4],
  119: ["acdf", 6],
  120: ["ac", 4],
  123: ["bf", 7],
  126: ["bcd", 5],
  128: ["cd", 5],
  134: ["ad", 4],
  136: ["abeg", 7],
  137: ["abd", 6],
  140: ["cd", 4],
  141: ["bd", 5],
  143: ["bcde", 6],
  144: ["ac", 4],
};

function expectStableHints(problem: ProblemDefinition) {
  expect(problem.hints.map(({ id, level }) => [id, level])).toEqual(
    ["focus", "strategy", "next-step"].map((level) => [
      `${problem.id}-${level}`,
      level,
    ]),
  );
}

describe("approved Informatics content", () => {
  it("matches the baseline dossier and preserves its independent answer keys", () => {
    const rows = readFileSync(
      "docs/02-research/grade5-informatics-practice-bank.md",
      "utf8",
    )
      .split("\n")
      .filter((line) => /^\|\d\d\|/.test(line));
    expect(rows).toHaveLength(32);
    const baseline = INFORMATICS_PROBLEMS.slice(0, rows.length);
    for (const [index, p] of baseline.entries()) {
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
      expectStableHints(p);
      const answer = solution.split(". ")[0];
      const printedKey = answer.match(/\(([a-d])\)$/)?.[1] ?? answer;
      expect(printedKey, p.id).toBe(baseKeys[index]);
      expect(p.solution.text).toBe(solution.slice(solution.indexOf(". ") + 2));
      const assessment = p.assessment;
      if (assessment.kind === "multiple-choice-set") {
        expect(assessment.expectedOptionIds).toEqual([baseKeys[index]]);
        expect(assessment.options.map((o) => o.label)).toEqual(
          options.slice(0, -1).split(/[,;] /),
        );
        expect(assessment.options.map((o) => o.id)).toEqual(
          "abcd".slice(0, assessment.options.length).split(""),
        );
      } else {
        expect(options).toBeUndefined();
        expect(assessment.expectedAnswer).toBe(baseKeys[index]);
      }
    }
  });

  it("uses reviewed wording, metadata and grading for all newly converted tasks", () => {
    const bankById = new Map(INFORMATICS_BANK.map((item) => [item.id, item]));
    const checked: string[] = [];
    for (const batch of ["a", "b", "c"]) {
      const dossierPath = `docs/02-research/grade5-informatics-olympiad-bank-v2/batch-${batch}.md`;
      const blocks = readFileSync(dossierPath, "utf8")
        .replace(/`/g, "")
        .split(/^### /m)
        .slice(1);
      for (const block of blocks) {
        const [, editorialId, title] = block.match(/^INF5-(\d+) · (.+)$/m)!;
        const number = Number(editorialId);
        if (number < 33) continue;
        const id = `inf5-${number}`;
        checked.push(id);
        const [, skill, band, response] = block.match(
          /^Skill: (\S+) \| Band: (\S+) \| Response: (\S+)/m,
        )!;
        expect(bankById.get(id), id).toEqual({
          id,
          skill,
          band: ["introductory", "intermediate", "extension"].indexOf(band),
        });
        const p = INFORMATICS_PROBLEMS[number - 1];
        expect(p).toMatchObject({
          id,
          title,
          grade: 5,
          subject: "informatics",
          provenance: { kind: "original", dossierPath },
        });
        const [, statement, answer, explanation, rawHints] = block.split(
          /^\*\*(?:Задача|Ответ|Решение|Подсказки)\.\*\*\s*/m,
        );
        const hints = Array.from(
          rawHints.matchAll(/^\d\. (.+)$/gm),
          (m) => m[1],
        );
        expect(p.hints.map(({ text }) => text)).toEqual(hints);
        expectStableHints(p);
        expect(p.solution.text).toBe(explanation.trim());
        const assessment = p.assessment;
        if (response === "integer") {
          expect(assessment).toEqual({
            kind: "nonnegative-integer",
            expectedAnswer: answer.trim().replace(/\.$/, ""),
          });
          expect(p.statement).toBe(statement.trim());
          continue;
        }
        expect(response).toBe("option-set");
        if (assessment.kind !== "multiple-choice-set")
          throw new Error(`Expected an option set for ${id}`);
        const [key, count] = v2OptionKeys[number];
        const ids = assessment.options.map(({ id }) => id);
        const expected = key.split("");
        expect(ids).toEqual("abcdefg".slice(0, count).split(""));
        expect(assessment.expectedOptionIds).toEqual(expected);
        const [prompt, choices = prompt] = statement
          .trim()
          .split(/\s+(?:среди вариантов —|[Вв]арианты(?: —|:))\s+/);
        expect(p.statement).toContain(prompt);
        let next = 0;
        for (const { label } of assessment.options) {
          const position = choices.indexOf(label, next);
          expect(position, `${id}: ${label}`).toBeGreaterThanOrEqual(next);
          next = position + label.length;
        }
        expect(
          checkMultipleChoiceSetAnswer([...expected].reverse(), ids, expected)
            .status,
        ).toBe("correct");
        expect(checkMultipleChoiceSetAnswer(ids, ids, expected).status).toBe(
          expected.length === ids.length ? "correct" : "incorrect",
        );
      }
    }
    expect(checked).toEqual(INFORMATICS_PROBLEMS.slice(32).map(({ id }) => id));
    expect(checked).toHaveLength(118);
  });

  it("registers all 150 readers without leaking server answer or support text", () => {
    expect(INFORMATICS_PROBLEMS).toHaveLength(150);
    expect(INFORMATICS_PROBLEMS.map(({ id }) => id)).toEqual(
      INFORMATICS_BANK.map(({ id }) => id),
    );
    for (const p of INFORMATICS_PROBLEMS) {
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

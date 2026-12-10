import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { LITERATURE_BANK } from "../domain/literature-bank";
import { LITERATURE_PROBLEMS } from "./literature-problems";
import {
  ALL_PRACTICE_PROBLEM_DEFINITIONS,
  getLearnerSafePracticeProblem,
} from "./problem-catalog";
import { PRACTICE_PACKS } from "../application/completed-practice-episode";
import identities from "./content-identities.json";
import { validatePracticeContent } from "./content-validation";

vi.mock("server-only", () => ({}));

// Independent solutions reconstructed before the reviewer saw the author keys.
const independentKeys =
  "b a c c b d a c b bd c a d ac b b d ac d a c c b bc d a ad c a b".split(" ");

it("matches the approved reading texts, questions, options, hints and independent keys", () => {
  expect(
    validatePracticeContent(
      ALL_PRACTICE_PROBLEM_DEFINITIONS,
      PRACTICE_PACKS,
      identities,
    ),
  ).toEqual([]);
  const dossier = readFileSync(
    "docs/02-research/grade5-literature-practice-bank.md",
    "utf8",
  );
  const [questions, answers] = dossier.split("## Подсказки, ответы и разборы");
  const works = questions.split(/(?=^## [A-J]\. )/m).slice(1);
  expect(works).toHaveLength(10);
  expect(LITERATURE_PROBLEMS).toHaveLength(30);

  for (const [index, problem] of LITERATURE_PROBLEMS.entries()) {
    const number = String(index + 1).padStart(2, "0");
    const work = works[Math.floor(index / 3)];
    const source =
      /Источник <([^>]+)>\n\n\*\*Текст для чтения\.\*\*(?:\n| )([\s\S]*?)\n\n###/m.exec(
        work,
      );
    const question = new RegExp(
      `^### LT${number} · .*?\\n([\\s\\S]*?)(?=^### |$(?![\\s\\S]))`,
      "m",
    ).exec(work)?.[1];
    const answer = new RegExp(
      `^### LT${number}\\n([\\s\\S]*?)(?=^### |$(?![\\s\\S]))`,
      "m",
    ).exec(answers)?.[1];
    if (!source || !question || !answer)
      throw new Error(`Missing dossier evidence for ${number}`);

    expect(problem.id).toBe(LITERATURE_BANK[index].id);
    expect(problem.subject).toBe("literature");
    expect(problem.reading).toMatchObject({
      url: decodeURI(source[1]),
      text: source[2],
    });
    expect(problem.statement).toBe(
      question
        .slice(0, question.indexOf("\nА."))
        .trim()
        .replace(
          /(?: Выбери один вариант\.| Отметь все подходящие варианты\.)/g,
          "",
        ),
    );
    expect(problem.assessment.kind).toBe("multiple-choice-set");
    if (problem.assessment.kind !== "multiple-choice-set")
      throw new Error(problem.id);
    expect(problem.assessment.expectedOptionIds).toEqual([
      ...independentKeys[index],
    ]);
    expect(problem.assessment.options.map(({ label }) => label)).toEqual(
      [...question.matchAll(/^[АБВГ]\. (.+)$/gm)].map((match) =>
        match[1].replace(/(?<=\d)–(?=\d)/gu, ", "),
      ),
    );
    expect(problem.hints.map(({ text }) => text)).toEqual(
      [...answer.matchAll(/^Подсказка [123]\. (.+)$/gm)].map(
        (match) => match[1],
      ),
    );
    expect(problem.hints).toHaveLength(
      ["12", "21", "30"].includes(number) ? 3 : 2,
    );
    expect(problem.solution.text).toBe(/^Разбор\. (.+)$/m.exec(answer)?.[1]);

    const publicProblem = getLearnerSafePracticeProblem(problem.id);
    expect(publicProblem.reading).toEqual(problem.reading);
    expect(publicProblem.response).not.toHaveProperty("expectedOptionIds");
    expect(publicProblem.solution).not.toHaveProperty("text");
    expect(publicProblem.hints.every((hint) => !("text" in hint))).toBe(true);
  }
});

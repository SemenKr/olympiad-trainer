import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import {
  LEGACY_LITERATURE_PROBLEM_ID,
  LITERATURE_BANK,
  LITERATURE_BASE_BANK,
  LITERATURE_V2_BANK,
} from "../domain/literature-bank";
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

const baselineEdits: Record<
  string,
  {
    reading?: readonly [string, string];
    statement?: string;
    hints?: Readonly<Record<number, string>>;
    solution?: string;
  }
> = {
  "01": {
    reading: [
      "Хозяин решил, что лев забудет горе, если получит другую собаку, но лев убил её.",
      "Хозяин решил, что лев забудет горе, и пустил в клетку другую собаку, но лев убил её.",
    ],
  },
  "02": {
    hints: {
      0: "Сравни, что лев делает после кормления и как ведёт себя рядом с первой собакой в конце.",
    },
    solution:
      "Лев мог съесть весь корм, но отдал часть собаке. Позже он никому не давал её унести. Эти действия прямо относятся к первой собаке. Обнюхивание и голод по отдельности не показывают одновременно заботу в начале и защиту в конце.",
  },
  "09": {
    solution:
      "Отец возвращает Мите его же высказывания из книжки. Мальчик может сравнить осенние слова с прежними желаниями и вспомнить, чему радовался раньше. Своего сезона отец не навязывает.",
  },
  "10": {
    reading: [
      "Он надеется, что «Сердцу будет веселей», и дважды просит:",
      "Он предлагает выпить и говорит: «Сердцу будет веселей». Затем дважды просит:",
    ],
  },
  "12": {
    solution:
      "Снаружи воет и плачет буря. В доме говорящий обращается к молчащей собеседнице и дважды просит её спеть. Контраст тревожных звуков и просьбы о песне поддерживает вывод о надежде на утешение. Текст не говорит, что собеседница уже поёт или что песня успокоила героя.",
  },
  "14": {
    hints: {
      1: "Подчеркни окончания от ударного гласного и сравни их на слух. В каждом варианте проверь оба слова.",
    },
  },
  "20": {
    hints: {
      1: "Выпиши, что произошло с возом, и отдельно найди предложение о поведении, которое подходит и к другой ситуации.",
    },
  },
  "21": {
    hints: {
      2: "Начни с примера про уборку. Почему усилия не дали результата? Проверь, совпадает ли эта причина с тем, что случилось с возом.",
    },
  },
  "24": {
    hints: {
      1: "Для каждого действия спроси: нужно ли животному придумать объяснение или план и сообщить его собеседнику?",
    },
  },
  "25": {
    statement: "Что показывает возвращение разбитого корыта в финале?",
  },
};

it("keeps baseline assessment contracts and applies adopted editorial edits", () => {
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
  const baseline = LITERATURE_PROBLEMS.slice(0, LITERATURE_BASE_BANK.length);
  expect(baseline).toHaveLength(30);

  for (const [index, problem] of baseline.entries()) {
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

    const editedReading =
      baselineEdits[String(Math.floor(index / 3) * 3 + 1).padStart(2, "0")]
        ?.reading;
    const edit = baselineEdits[number];
    expect(problem.id).toBe(LITERATURE_BASE_BANK[index].id);
    expect(problem.subject).toBe("literature");
    expect(problem.reading).toMatchObject({
      url: decodeURI(source[1]),
      text: editedReading ? source[2].replace(...editedReading) : source[2],
    });
    expect(problem.statement).toBe(
      edit?.statement ??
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
        (match, hintIndex) => edit?.hints?.[hintIndex] ?? match[1],
      ),
    );
    expect(problem.hints).toHaveLength(
      ["12", "21", "30"].includes(number) ? 3 : 2,
    );
    expect(problem.solution.text).toBe(
      edit?.solution ?? /^Разбор\. (.+)$/m.exec(answer)?.[1],
    );

    const publicProblem = getLearnerSafePracticeProblem(problem.id);
    expect(publicProblem.reading).toEqual(problem.reading);
    expect(publicProblem.response).not.toHaveProperty("expectedOptionIds");
    expect(publicProblem.solution).not.toHaveProperty("text");
    expect(publicProblem.hints.every((hint) => !("text" in hint))).toBe(true);
  }
});

it("maps every reviewed V2 card to its reading, skill, level, answer, options and hint IDs", () => {
  const directory = "docs/02-research/grade5-literature-olympiad-bank-v2";
  const optionIds = [..."АБВГДЕЖ"];
  const bands = ["introductory", "intermediate", "extension"];
  const editedHints: Record<string, Readonly<Record<number, string>>> = {
    "031": {
      2: "Прочитай предложение со словами «когда он вернулся». Составь по нему одну короткую запись о Лиде и её варежках.",
    },
    "049": {
      1: "Сначала найди, в чём дед сомневается. Затем отметь, согласна ли Зоя с ним.",
      2: "Проследи, как Зоя называет камешек после слова «Знаю». Как это помогает понять её решение?",
    },
    "069": {
      2: "Проверь, какую информацию о полке можно сообщить читателю заметки. Достаточно ли данных, чтобы по этому же тексту собрать стойку?",
    },
    "088": {
      2: "Проверь, что он принёс к рамке, и найди запись, которая не вводит новых предметов.",
    },
  };
  const seenIds = new Set<string>();
  const seenWorkIds = new Set<string>();

  for (const letter of ["a", "b", "c"]) {
    const dossierPath = `${directory}/batch-${letter}.md`;
    const dossier = readFileSync(dossierPath, "utf8");

    for (const work of dossier.split(/^## /m).slice(1)) {
      const sections = work.split(/^### LIT5-(\d{3}) · /m);
      const workId =
        /^Provenance: Original Olympiad Trainer \| Work: (\S+)$/m.exec(
          sections[0],
        )?.[1];
      if (!workId)
        throw new Error(`Missing Literature reading in ${dossierPath}`);
      const reading = sections[0]
        .slice(sections[0].indexOf("\n"), sections[0].indexOf("\nProvenance:"))
        .trim()
        .replace(/^\*\*Текст для чтения\.\*\* ?/m, "")
        .replace(/^\*\*(Текст [АБ]\.)\*\*/gm, "$1")
        .replace(/^> ?/gm, "")
        .replace(/\\$/gm, "")
        .trim();
      expect(seenWorkIds.has(workId)).toBe(false);
      seenWorkIds.add(workId);

      for (let i = 1; i < sections.length; i += 2) {
        const [number, card] = sections.slice(i, i + 2);
        const id = `lit5-${Number(number)}`;
        const entry = LITERATURE_V2_BANK.find((item) => item.id === id);
        const problem = LITERATURE_PROBLEMS.find((item) => item.id === id);
        if (
          !entry ||
          !problem ||
          problem.assessment.kind !== "multiple-choice-set"
        )
          throw new Error(`Missing reviewed Literature card ${id}`);

        const [, skill, band] =
          /^Skill: (\S+) \| Band: (\S+) \| Response: option-set$/m.exec(card) ??
          [];
        expect(entry).toMatchObject({
          workId,
          skill,
          band: bands.indexOf(band),
        });
        expect(problem.reading?.text).toBe(reading);
        expect(problem.provenance).toMatchObject({
          kind: "original",
          dossierPath,
        });
        const statement = /^\*\*Задача\.\*\* (.+)$/m
          .exec(card)?.[1]
          .replace(
            / (?:Выбери один вариант|Отметь все подходящие(?: варианты)?|Отметь оба|Отметь обе)\.$/,
            "",
          );
        expect(problem.title).toBe(
          number === "054" ? "Что меняет замена образа" : card.split("\n")[0],
        );
        expect(problem.statement).toBe(
          number === "054"
            ? statement?.replace("тонкой полосой света", "светлым пятном")
            : statement,
        );

        const expectedOptions = [...card.matchAll(/^([АБВГДЕЖ])\. (.+)$/gm)];
        expect(problem.assessment.options).toEqual(
          expectedOptions.map(([, label, option]) => ({
            id: String.fromCharCode(97 + optionIds.indexOf(label)),
            label: `${label}. ${
              number === "054"
                ? option
                    .replace(/\\$/, "")
                    .replace("светлой полосы", "светлого пятна")
                : option.replace(/\\$/, "")
            }`,
          })),
        );
        const key = /^\*\*Ответ\.\*\* ([^.]+)\./m.exec(card)?.[1];
        expect(key).toBeDefined();
        expect(problem.assessment.expectedOptionIds).toEqual(
          key
            ?.split(", ")
            .map((label) => String.fromCharCode(97 + optionIds.indexOf(label))),
        );
        const sourceHints = [...card.matchAll(/^[123]\. (.+)$/gm)];
        expect(problem.hints.map(({ id }) => id)).toEqual([
          `${id}-focus`,
          `${id}-strategy`,
          `${id}-next-step`,
        ]);
        expect(problem.hints.map(({ text }) => text)).toEqual(
          sourceHints.map(
            ([, text], index) => editedHints[number]?.[index] ?? text,
          ),
        );
        expect(problem.solution.text).toBe(
          /^\*\*Решение\.\*\* (.+)$/m.exec(card)?.[1],
        );
        const publicProblem = getLearnerSafePracticeProblem(id);
        expect(publicProblem.response).not.toHaveProperty("expectedOptionIds");
        expect(publicProblem.hints.every((hint) => !("text" in hint))).toBe(
          true,
        );
        expect(publicProblem.solution).not.toHaveProperty("text");
        expect(seenIds.has(id)).toBe(false);
        seenIds.add(id);
      }
    }
  }

  expect(seenIds.size).toBe(70);
  expect(seenWorkIds.size).toBe(36);
  expect(LITERATURE_PROBLEMS.map(({ id }) => id)).toEqual(
    LITERATURE_BANK.map(({ id }) => id),
  );
});

it("adds corrected fox evidence under a fresh reader ID while keeping the original key", () => {
  const legacy = LITERATURE_PROBLEMS.find(
    ({ id }) => id === LEGACY_LITERATURE_PROBLEM_ID,
  );
  const corrected = LITERATURE_PROBLEMS.find(({ id }) => id === "lit5-101");
  expect(legacy?.assessment).toMatchObject({
    options: expect.arrayContaining([
      {
        id: "a",
        label: "Лисица заинтересовалась сыром ещё до начала разговора.",
      },
    ]),
    expectedOptionIds: ["a", "c"],
  });
  expect(corrected?.assessment).toMatchObject({
    options: expect.arrayContaining([
      {
        id: "a",
        label: "Лисица учуяла сыр ещё до того, как заговорила с Вороной.",
      },
    ]),
    expectedOptionIds: ["a", "c"],
  });
  expect(corrected?.reading).toEqual(legacy?.reading);
  expect(corrected?.assessment).toMatchObject({
    options: [
      {
        id: "a",
        label: "Лисица учуяла сыр ещё до того, как заговорила с Вороной.",
      },
      { id: "b", label: "Ворона держала сыр во рту." },
      {
        id: "c",
        label:
          "Лисица попросила Ворону спеть, а после падения сыра убежала с добычей.",
      },
      { id: "d", label: "Рассказчик предупредил читателя о вреде лести." },
    ],
  });
  expect(corrected?.hints.map((hint) => hint.text)).toEqual([
    "Раздели вопрос на две части. Где в тексте ещё не начался разговор, а где уже прозвучала похвала?",
    "Для первой части найди действие самой Лисицы. Для второй проследи, что изменилось после её последней просьбы.",
  ]);
  expect(corrected?.solution.text).toContain("та раскрыла клюв, и сыр выпал");
  const shell = getLearnerSafePracticeProblem("lit5-101");
  expect(shell.response).not.toHaveProperty("expectedOptionIds");
  expect(shell.hints.every((hint) => !("text" in hint))).toBe(true);
  expect(shell.solution).not.toHaveProperty("text");
  expect(
    LITERATURE_V2_BANK.map<string>(({ id }) => id).includes(
      LEGACY_LITERATURE_PROBLEM_ID,
    ),
  ).toBe(false);
});

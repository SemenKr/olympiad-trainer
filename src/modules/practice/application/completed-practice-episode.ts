import { browserProblemMetadata } from "./browser-problem-metadata.generated";
import { MATH_BATCH_A_PACKS } from "./math-batch-a-packs";
import {
  isCoursePlanVersion,
  readCoursePracticePlan,
  practiceCourseContent,
  readPracticeSubject,
  type PracticeSubject,
  type CoursePracticePlan,
} from "../domain/practice-course";
import type { PracticeSummary } from "./practice-state";
import {
  practiceCheckpointId,
  type ReasoningCheckpointObservation,
} from "./reasoning-checkpoint";

export const CORE_EPISODE_PROBLEM_IDS = [
  "coinciding-seats",
  "guaranteed-sock-pair",
  "table-impossible-sums",
] as const;
export const CORE_PLAN_V1_PROBLEM_IDS = [
  ...CORE_EPISODE_PROBLEM_IDS,
  "chocolate-promotion-price",
  "cutout-area-ratio",
  "granddaughters-first",
  "domino-placements",
  "rabbit-carrot-shortfall",
  "four-houses-distance-cases",
  "school-lesson-teacher-count",
] as const;

export const SELECTED_PRACTICE_VERSION = 6;

export type SelectedPracticePlan = Readonly<{
  version: typeof SELECTED_PRACTICE_VERSION;
  grade: 5;
  subject: PracticeSubject;
  problemIds: readonly [string];
}>;

export type CorePracticePlan =
  | Readonly<{
      version: 1 | 2;
      problemIds: readonly string[];
    }>
  | CoursePracticePlan
  | SelectedPracticePlan;

export function validateCorePracticePlan(
  value: unknown,
): CorePracticePlan | null {
  if (record(value) && isCoursePlanVersion(value.version))
    return readCoursePracticePlan(value);
  if (record(value) && value.version === SELECTED_PRACTICE_VERSION) {
    const subject = readPracticeSubject("5", value.subject);
    const ids = value.problemIds;
    if (
      !exactKeys(value, ["version", "grade", "subject", "problemIds"]) ||
      value.grade !== 5 ||
      !subject ||
      !denseArray(ids) ||
      ids.length !== 1 ||
      typeof ids[0] !== "string" ||
      !selectedPlanProblemIds[subject].has(ids[0])
    )
      return null;
    return {
      version: SELECTED_PRACTICE_VERSION,
      grade: 5,
      subject,
      problemIds: [ids[0]],
    };
  }
  if (
    !record(value) ||
    !exactKeys(value, ["version", "problemIds"]) ||
    !denseArray(value.problemIds) ||
    ![3, 5, 10].includes(value.problemIds.length)
  )
    return null;
  const ids = value.problemIds;
  if (value.version === 1) {
    if (!ids.every((id, i) => id === CORE_PLAN_V1_PROBLEM_IDS[i])) return null;
  } else if (value.version === 2) {
    if (
      new Set(ids).size !== ids.length ||
      !ids.every((id) => typeof id === "string" && coreV2ProblemIds.has(id))
    )
      return null;
  } else return null;
  return { version: value.version, problemIds: ids as string[] };
}

export const TRANSFER_EPISODE_PROBLEM_IDS = [
  "brothers-ages-products",
  "parrots-guaranteed-colors",
] as const;
export const EXPLORATION_EPISODE_PROBLEM_ID =
  "pages-without-digit-one" as const;
export const PRACTICE_PACKS = [
  {
    id: "pack-a",
    name: "Разные способы рассуждать",
    problemIds: [
      "granddaughters-first",
      "cutout-area-ratio",
      "domino-placements",
    ],
  },
  {
    id: "pack-b",
    name: "Связи и закономерности",
    problemIds: [
      "truck-car-same-arrival",
      "knights-all-or-none",
      "boastful-fisherman-streak",
    ],
  },
  {
    id: "pack-c",
    name: "Числа и структуры",
    problemIds: [
      "largest-valid-eight-digit",
      "three-numbers-digit-sums",
      "mountain-plain-flights",
    ],
  },
  {
    id: "pack-d",
    name: "Считаем по устройству",
    problemIds: [
      "exact-coin-payments",
      "odd-neighbor-sugar-cubes",
      "last-student-friends",
    ],
  },
  {
    id: "pack-e",
    name: "Условия и противоречия",
    problemIds: [
      "lineup-six-hooligans",
      "two-true-journalists",
      "neighbor-comparison-codes",
    ],
  },
  {
    id: "pack-f",
    name: "Модели и стратегии",
    problemIds: [
      "five-piles-stones",
      "untouched-matchstick-figures",
      "mountain-numbers-over-77777",
    ],
  },
  {
    id: "pack-g",
    name: "Границы и подсчёт",
    problemIds: [
      "nonadjacent-row-seating",
      "eighteen-piece-pie-cuts",
      "multiples-prefix-count",
    ],
  },
  {
    id: "pack-h",
    name: "Пропорции и баланс",
    problemIds: [
      "rabbit-carrot-shortfall",
      "grade-average-fives",
      "magic-forest-coin-difference",
    ],
  },
  {
    id: "pack-i",
    name: "Порядок и связи",
    problemIds: [
      "four-houses-distance-cases",
      "ivanov-older-brother-count",
      "cube-red-face-sums",
    ],
  },
  {
    id: "pack-j",
    name: "Считаем и сравниваем",
    problemIds: [
      "chocolate-promotion-price",
      "school-lesson-teacher-count",
      "soldier-figures-guarantee",
    ],
  },
  {
    id: "pack-k",
    name: "Выводы и доказательства",
    problemIds: [
      "apple-harvest-assignments",
      "liar-council-maximum",
      "central-coin-column",
    ],
  },
  {
    id: "pack-l",
    name: "Порядок и варианты",
    problemIds: [
      "five-fridays-calendar",
      "circular-table-seat-count",
      "balanced-six-groups",
    ],
  },
  {
    id: "pack-m",
    name: "Условия и выводы",
    problemIds: [
      "false-box-labels",
      "pirate-coin-redistribution",
      "bicycle-lock-code",
    ],
  },
  {
    id: "pack-n",
    name: "Позиции и подсчёт",
    problemIds: [
      "crow-wire-positions",
      "maximum-grid-neighbor-sum",
      "rectangle-knight-count",
    ],
  },
  {
    id: "pack-o",
    name: "Числа и закономерности",
    problemIds: [
      "winter-day-number",
      "six-position-colorings",
      "five-lamp-pattern",
    ],
  },
  {
    id: "pack-p",
    name: "Считаем части",
    problemIds: [
      "cut-paper-triangle-count",
      "colored-clay-piece-count",
      "square-border-tile-count",
    ],
  },
  {
    id: "pack-q",
    name: "Сравниваем условия",
    problemIds: [
      "diamond-emerald-balance",
      "constant-scale-error",
      "rabbit-middle-cage",
    ],
  },
  {
    id: "pack-r",
    name: "Порядок и изменения",
    problemIds: [
      "reversed-number-tens-digit",
      "corridor-single-layer",
      "alternating-queue-swaps",
    ],
  },
  {
    id: "pack-s",
    name: "Рисунки и рассуждения",
    problemIds: [
      "original-two-frames",
      "original-notched-sheet",
      "original-path-via-k",
    ],
  },
  {
    id: "pack-t",
    name: "Условия, варианты и гарантия",
    problemIds: [
      "original-linked-code",
      "original-signal-flags",
      "original-two-color-pairs",
    ],
  },
  {
    id: "pack-u",
    name: "От условия к рассуждению",
    problemIds: [
      "original-box-totals",
      "original-fourteen-cards",
      "original-bead-badges",
    ],
  },
  {
    id: "pack-v",
    name: "Логика и расположение",
    problemIds: [
      "treasure-around-table",
      "marked-rectangle-cell",
      "street-crossing-coverage",
    ],
  },
  {
    id: "pack-w",
    name: "Фигуры и их границы",
    problemIds: [
      "square-columns-perimeter",
      "raised-cell-tilings",
      "two-outlines-rectangle-area",
    ],
  },
  {
    id: "pack-x",
    name: "Сравнения и подсчёт",
    problemIds: [
      "three-candy-box-balances",
      "fruit-weight-order",
      "dance-attendance",
    ],
  },
  {
    id: "pack-y",
    name: "Условия и исключения",
    problemIds: [
      "hidden-double-topping",
      "family-age-order",
      "cube-opposite-sums",
    ],
  },
  {
    id: "pack-z",
    name: "Доли и скрытые условия",
    problemIds: ["four-animal-shares", "cap-swap-cycle", "robot-two-distances"],
  },
  {
    id: "pack-aa",
    name: "Варианты и разбиения",
    problemIds: [
      "four-numbers-ten-threes",
      "knights-divisor-count",
      "stepped-outline-perimeter",
    ],
  },
  {
    id: "pack-ab",
    name: "Схемы и соответствия",
    problemIds: [
      "quest-teammate-matching",
      "tower-visible-bricks",
      "equal-triangle-digit-products",
    ],
  },
  {
    id: "pack-ac",
    name: "Масса, расстояние, узор",
    problemIds: [
      "filled-cookie-weight-ratio",
      "houses-at-equal-intervals",
      "alternating-pool-tile-layers",
    ],
  },
  {
    id: "pack-ad",
    name: "Шаги и условия",
    problemIds: [
      "football-line-elimination",
      "gym-outfit-colors",
      "gel-pen-price-ratio",
    ],
  },
  {
    id: "pack-ae",
    name: "Числа на линиях",
    problemIds: [
      "restore-grid-row-sums",
      "seven-line-number-puzzle",
      "five-lines-missing-number",
    ],
  },
  {
    id: "pack-af",
    name: "Разрезы и подсчёт",
    problemIds: [
      "square-cutout-perimeter",
      "bridged-grid-square-count",
      "nested-corner-tilings",
    ],
  },
] as const satisfies readonly Readonly<{
  id: string;
  name: string;
  problemIds: readonly [string, string, string];
}>[];
export const ALL_PRACTICE_PACKS = [...PRACTICE_PACKS, ...MATH_BATCH_A_PACKS];
export type PracticePack = (typeof ALL_PRACTICE_PACKS)[number];

// Saved Core admits the fixed and standalone carriers and public Pack members.
// Rehearsal IDs are readable through the dedicated Pack protocol.
const coreV2ProblemIds: ReadonlySet<string> = new Set([
  ...CORE_EPISODE_PROBLEM_IDS,
  ...TRANSFER_EPISODE_PROBLEM_IDS,
  EXPLORATION_EPISODE_PROBLEM_ID,
  ...PRACTICE_PACKS.flatMap((pack) => pack.problemIds),
]);

export const PUBLIC_MATHEMATICS_PROBLEM_IDS = coreV2ProblemIds;

const selectedPlanProblemIds: Record<PracticeSubject, ReadonlySet<string>> = {
  mathematics: PUBLIC_MATHEMATICS_PROBLEM_IDS,
  russian: new Set(practiceCourseContent.russian.bank.map(({ id }) => id)),
  informatics: new Set(
    practiceCourseContent.informatics.bank.map(({ id }) => id),
  ),
  literature: new Set(
    practiceCourseContent.literature.bank.map(({ id }) => id),
  ),
};

export type PackId = PracticePack["id"];
export type PublicPackId = (typeof PRACTICE_PACKS)[number]["id"];
export const PACK_A_PROBLEM_IDS = PRACTICE_PACKS[0].problemIds;
export const PACK_B_PROBLEM_IDS = PRACTICE_PACKS[1].problemIds;
export const PACK_C_PROBLEM_IDS = PRACTICE_PACKS[2].problemIds;

export function packById(value: unknown): PracticePack | null {
  return ALL_PRACTICE_PACKS.find((pack) => pack.id === value) ?? null;
}

export function packHref(packId: PackId): string {
  return packId === PRACTICE_PACKS[0].id
    ? "/practice/pack"
    : `/practice/pack?pack=${packId}`;
}

export function packProblemIds(packId: PackId) {
  return packById(packId)!.problemIds;
}

export function packIdFromProblemIds(
  problemIds: readonly string[],
): PackId | null {
  if (problemIds.length !== 3) return null;
  return (
    ALL_PRACTICE_PACKS.find((pack) =>
      pack.problemIds.every((id, index) => id === problemIds[index]),
    )?.id ?? null
  );
}

// Early Finish records only opened tasks, in the registered Pack order.
export function packIdFromCompletedProblemIds(
  problemIds: readonly string[],
): PackId | null {
  if (problemIds.length < 1 || problemIds.length > 3) return null;
  const matches = ALL_PRACTICE_PACKS.filter((pack) =>
    Array.from(problemIds).every((id, index) => id === pack.problemIds[index]),
  );
  return matches.length === 1 ? matches[0].id : null;
}

export type CompletedPracticeProblemFact = Readonly<{
  problemId: string;
  outcome: "no-valid-submissions" | "incorrect-only" | "eventually-correct";
  skipped: boolean;
  validSubmissionCount: number;
  hintLevelsExposed: readonly ("focus" | "strategy" | "next-step")[];
  solutionExposed: boolean;
  checkpoint: Readonly<{
    checkpointId: string;
    outcome: "correct" | "incorrect";
  }> | null;
}>;

export type CompletedPracticeEpisodeFactsV1 = Readonly<{
  version: 1;
  problems: readonly CompletedPracticeProblemFact[];
}>;
export type CompletedPracticeEpisodeFacts =
  | CompletedPracticeEpisodeFactsV1
  | Readonly<{
      version: 2;
      plan: CorePracticePlan;
      problems: readonly CompletedPracticeProblemFact[];
    }>;
export type CompletedPracticeEpisodeMode =
  "core" | "transfer" | "exploration" | "pack" | "review";

type CompletedResult = Readonly<{
  problemId: string;
  summary: PracticeSummary;
  taskOutcome?: "skipped";
  reasoningCheckpointObservation?: ReasoningCheckpointObservation;
}>;

export function completedEpisodeFacts(
  results: readonly CompletedResult[],
  plan?: CorePracticePlan,
): CompletedPracticeEpisodeFacts {
  const problems = results.map((result) => ({
    problemId: result.problemId,
    outcome: result.summary.outcome,
    skipped: result.taskOutcome === "skipped",
    validSubmissionCount: result.summary.validSubmissionCount,
    hintLevelsExposed: result.summary.hintExposures.map((hint) => hint.level),
    solutionExposed: result.summary.solutionExposure !== null,
    checkpoint: result.reasoningCheckpointObservation
      ? {
          checkpointId: result.reasoningCheckpointObservation.checkpointId,
          outcome: result.reasoningCheckpointObservation.outcome,
        }
      : null,
  }));
  return plan ? { version: 2, plan, problems } : { version: 1, problems };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  return (
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function denseArray(value: unknown): value is unknown[] {
  return (
    Array.isArray(value) &&
    Array.from(value.keys()).every((index) => Object.hasOwn(value, index))
  );
}

export function validateCompletedEpisode(
  mode: unknown,
  value: unknown,
): CompletedPracticeEpisodeFacts | null {
  if (record(value) && value.version === 2) {
    const plan = validateCorePracticePlan(value.plan);
    if (
      mode !== "core" ||
      !plan ||
      !exactKeys(value, ["version", "plan", "problems"]) ||
      !denseArray(value.problems) ||
      value.problems.length < 1 ||
      value.problems.length > plan.problemIds.length ||
      !value.problems.every(
        (fact, i) =>
          record(fact) &&
          fact.problemId === plan.problemIds[i] &&
          (fact.checkpoint === null ||
            (plan.version === 2
              ? record(fact.checkpoint) &&
                fact.checkpoint.checkpointId ===
                  practiceCheckpointId(plan.problemIds[i])
              : plan.version === 1 && i < CORE_EPISODE_PROBLEM_IDS.length)),
      ) ||
      !validCompletedProblemFacts(mode, value.problems)
    )
      return null;
    return {
      version: 2,
      plan,
      problems: (value.problems as CompletedPracticeProblemFact[]).map(
        (fact) => ({
          problemId: fact.problemId,
          outcome: fact.outcome,
          skipped: fact.skipped,
          validSubmissionCount: fact.validSubmissionCount,
          hintLevelsExposed: fact.hintLevelsExposed,
          solutionExposed: fact.solutionExposed,
          checkpoint: fact.checkpoint && {
            checkpointId: fact.checkpoint.checkpointId,
            outcome: fact.checkpoint.outcome,
          },
        }),
      ),
    };
  }
  if (
    !record(value) ||
    !exactKeys(value, ["version", "problems"]) ||
    value.version !== 1 ||
    !denseArray(value.problems)
  )
    return null;
  const problems = value.problems;
  if (mode === "core") {
    if (
      problems.length < 1 ||
      problems.length > CORE_EPISODE_PROBLEM_IDS.length ||
      !problems.every(
        (fact, index) =>
          record(fact) && fact.problemId === CORE_EPISODE_PROBLEM_IDS[index],
      )
    )
      return null;
  } else if (mode === "pack") {
    if (
      !packIdFromCompletedProblemIds(
        problems.map((fact) =>
          record(fact) && typeof fact.problemId === "string"
            ? fact.problemId
            : "",
        ),
      )
    )
      return null;
  } else if (mode === "transfer") {
    const first = problems[0];
    if (
      problems.length !== 1 ||
      !record(first) ||
      !TRANSFER_EPISODE_PROBLEM_IDS.some((id) => id === first.problemId)
    )
      return null;
  } else if (mode === "review") {
    if (
      problems.length !== 1 ||
      !record(problems[0]) ||
      problems[0].problemId !== "coinciding-seats"
    )
      return null;
  } else if (mode === "exploration") {
    if (
      problems.length !== 1 ||
      !record(problems[0]) ||
      problems[0].problemId !== EXPLORATION_EPISODE_PROBLEM_ID
    )
      return null;
  } else return null;

  if (!validCompletedProblemFacts(mode, problems)) return null;
  return value as CompletedPracticeEpisodeFactsV1;
}

// Structure alone does not establish Pack membership. Finish must continue to
// use validateCompletedEpisode, which checks the registered ordered prefix.
export function validatePackEpisodeStructure(
  value: unknown,
): CompletedPracticeEpisodeFactsV1 | null {
  if (
    !record(value) ||
    !exactKeys(value, ["version", "problems"]) ||
    value.version !== 1 ||
    !denseArray(value.problems) ||
    value.problems.length < 1 ||
    value.problems.length > 3 ||
    !value.problems.every(
      (fact) =>
        record(fact) &&
        typeof fact.problemId === "string" &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fact.problemId),
    ) ||
    new Set(
      value.problems.map((fact) => (fact as Record<string, unknown>).problemId),
    ).size !== value.problems.length ||
    !validCompletedProblemFacts("pack", value.problems)
  )
    return null;
  return value as CompletedPracticeEpisodeFactsV1;
}

function validCompletedProblemFacts(
  mode: unknown,
  problems: readonly unknown[],
): boolean {
  for (const fact of problems) {
    if (
      !record(fact) ||
      !exactKeys(fact, [
        "problemId",
        "outcome",
        "skipped",
        "validSubmissionCount",
        "hintLevelsExposed",
        "solutionExposed",
        "checkpoint",
      ]) ||
      typeof fact.problemId !== "string" ||
      typeof fact.skipped !== "boolean" ||
      typeof fact.solutionExposed !== "boolean" ||
      !Number.isSafeInteger(fact.validSubmissionCount) ||
      (fact.validSubmissionCount as number) < 0 ||
      !denseArray(fact.hintLevelsExposed) ||
      !fact.hintLevelsExposed.every(
        (level, index) => level === ["focus", "strategy", "next-step"][index],
      )
    )
      return false;
    const hintCount = Object.hasOwn(browserProblemMetadata, fact.problemId)
      ? browserProblemMetadata[
          fact.problemId as keyof typeof browserProblemMetadata
        ].hints.length
      : undefined;
    if (
      fact.hintLevelsExposed.length > (hintCount ?? 3) ||
      (fact.validSubmissionCount === 0 &&
        fact.outcome !== "no-valid-submissions") ||
      (fact.validSubmissionCount !== 0 &&
        fact.outcome !== "incorrect-only" &&
        fact.outcome !== "eventually-correct") ||
      (fact.skipped &&
        (fact.outcome === "eventually-correct" ||
          fact.solutionExposed ||
          fact.checkpoint !== null)) ||
      (fact.solutionExposed &&
        (fact.validSubmissionCount === 0 ||
          fact.hintLevelsExposed.length < 2 ||
          (hintCount !== undefined &&
            fact.hintLevelsExposed.length !== hintCount))) ||
      ((mode === "pack" || mode === "review") && fact.checkpoint !== null)
    )
      return false;
    if (
      fact.checkpoint !== null &&
      (!record(fact.checkpoint) ||
        !exactKeys(fact.checkpoint, ["checkpointId", "outcome"]) ||
        typeof fact.checkpoint.checkpointId !== "string" ||
        (fact.checkpoint.outcome !== "correct" &&
          fact.checkpoint.outcome !== "incorrect") ||
        fact.outcome !== "eventually-correct" ||
        fact.solutionExposed)
    )
      return false;
  }
  return true;
}

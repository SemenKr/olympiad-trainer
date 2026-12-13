export const MATH_BATCH_A_PACKS = [
  {
    id: "pack-math-a1",
    name: "Величины и общая часть",
    problemIds: ["math-a01", "math-a02", "math-a03"],
  },
  {
    id: "pack-math-a2",
    name: "Как меняются величины",
    problemIds: ["math-a04", "math-a05", "math-a06"],
  },
  {
    id: "pack-math-a3",
    name: "Цифры и разряды",
    problemIds: ["math-a07", "math-a08", "math-a09"],
  },
  {
    id: "pack-math-a4",
    name: "Группы и остатки",
    problemIds: ["math-a10", "math-a11", "math-a12"],
  },
  {
    id: "pack-math-a5",
    name: "Условия вместе",
    problemIds: ["math-a13", "math-a14", "math-a15"],
  },
  {
    id: "pack-math-a6",
    name: "Пределы и перебор",
    problemIds: ["math-a16", "math-a17", "math-a18"],
  },
] as const;

export function isMathBatchAPack(packId: string) {
  return MATH_BATCH_A_PACKS.some((pack) => pack.id === packId);
}

const mathBatchAProblemIds: ReadonlySet<string> = new Set(
  MATH_BATCH_A_PACKS.flatMap((pack) => pack.problemIds),
);

export function isMathBatchAProblem(problemId: string) {
  return mathBatchAProblemIds.has(problemId);
}

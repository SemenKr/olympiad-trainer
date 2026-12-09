import type { ProblemDefinition } from "./problem-catalog";

export type AuthoredPracticeProblem = {
  id: string;
  title: string;
  statement: string;
  assessment: ProblemDefinition["assessment"];
  hints: readonly [string, string] | readonly [string, string, string];
  explanation: string;
};

export function originalPracticeBank(
  authored: readonly AuthoredPracticeProblem[],
  provenance: Extract<ProblemDefinition["provenance"], { kind: "original" }>,
): readonly ProblemDefinition[] {
  return authored.map(
    ({ id, title, statement, assessment, hints, explanation }) => ({
      id,
      grade: 5,
      subject: provenance.subject,
      provenance,
      title,
      statement,
      assessment,
      hints: [
        { id: `${id}-focus`, level: "focus", text: hints[0] },
        { id: `${id}-strategy`, level: "strategy", text: hints[1] },
        ...(hints.length === 2
          ? ([] as const)
          : ([
              { id: `${id}-next-step`, level: "next-step", text: hints[2] },
            ] as const)),
      ],
      solution: {
        id: `${id}-solution`,
        kind: "original-explanation",
        text: explanation,
      },
    }),
  );
}

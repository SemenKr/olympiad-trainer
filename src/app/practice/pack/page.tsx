import {
  ADAPTIVE_TRANSFER_PROBLEM_ID,
  ENUMERATION_EXPLORATION_PROBLEM_ID,
  getLearnerSafePracticeProblem,
  getLearnerSafePackProblems,
  PARROTS_TRANSFER_PROBLEM_ID,
  PRACTICE_SESSION_PROBLEM_IDS,
} from "../../../modules/practice/server/problem-catalog";
import { notFound } from "next/navigation";
import { PracticeSession } from "../../../modules/practice/ui/practice-session";
import {
  packById,
  PRACTICE_PACKS,
} from "../../../modules/practice/application/completed-practice-episode";
import { isMathBatchAPack } from "../../../modules/practice/application/math-batch-a-packs";
import { mathBatchARehearsalEnabled } from "../../../modules/practice/server/math-batch-a-admission";

export default async function PackPracticePage({
  searchParams,
}: {
  searchParams: Promise<{ pack?: string | string[] }>;
}) {
  const requested = (await searchParams).pack;
  const pack =
    requested === undefined ? PRACTICE_PACKS[0] : packById(requested);
  if (!pack || (isMathBatchAPack(pack.id) && !mathBatchARehearsalEnabled()))
    notFound();
  return (
    <PracticeSession
      problems={
        PRACTICE_SESSION_PROBLEM_IDS.map(getLearnerSafePracticeProblem) as [
          ReturnType<typeof getLearnerSafePracticeProblem>,
          ReturnType<typeof getLearnerSafePracticeProblem>,
          ReturnType<typeof getLearnerSafePracticeProblem>,
        ]
      }
      packs={getLearnerSafePackProblems()}
      transferProblem={getLearnerSafePracticeProblem(
        ADAPTIVE_TRANSFER_PROBLEM_ID,
      )}
      parrotsProblem={getLearnerSafePracticeProblem(
        PARROTS_TRANSFER_PROBLEM_ID,
      )}
      pagesProblem={getLearnerSafePracticeProblem(
        ENUMERATION_EXPLORATION_PROBLEM_ID,
      )}
      startMode="pack"
      startPackId={pack.id}
    />
  );
}

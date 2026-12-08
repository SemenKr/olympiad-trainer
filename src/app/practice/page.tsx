import Link from "next/link";
import {
  readPracticeSubject,
  type PracticeSubject,
} from "../../modules/practice/domain/practice-course";
import { coursePracticeAdmissionEnabled } from "../../modules/practice/server/russian-practice-admission";
import { adaptiveCoreAdmissionEnabled } from "../../modules/practice/server/adaptive-core-admission";
import {
  getLearnerSafePracticeProblem,
  getLearnerSafePackProblems,
  ADAPTIVE_TRANSFER_PROBLEM_ID,
  PARROTS_TRANSFER_PROBLEM_ID,
  ENUMERATION_EXPLORATION_PROBLEM_ID,
  PRACTICE_SESSION_PROBLEM_IDS,
} from "@/modules/practice/server/problem-catalog";
import { PracticeSession } from "@/modules/practice/ui/practice-session";

type PracticeQuery = Promise<Record<string, string | string[] | undefined>>;

export default function PracticePage({
  searchParams,
}: {
  searchParams?: PracticeQuery;
}) {
  return searchParams ? (
    <PracticeCoursePage searchParams={searchParams} />
  ) : (
    PracticePageContent({})
  );
}

async function PracticeCoursePage({
  searchParams,
}: {
  searchParams: PracticeQuery;
}) {
  const { grade, subject } = await searchParams;
  const selected = readPracticeSubject(grade, subject);
  if (!selected)
    return (
      <main>
        <h1>Этот курс пока недоступен</h1>
        <Link href="/">Выбрать предмет</Link>
      </main>
    );
  return <PracticePageContent subject={selected} />;
}

function PracticePageContent({
  subject = "mathematics",
}: {
  subject?: PracticeSubject;
}) {
  const problems = [
    getLearnerSafePracticeProblem(PRACTICE_SESSION_PROBLEM_IDS[0]),
    getLearnerSafePracticeProblem(PRACTICE_SESSION_PROBLEM_IDS[1]),
    getLearnerSafePracticeProblem(PRACTICE_SESSION_PROBLEM_IDS[2]),
  ] as const;

  const adaptive = adaptiveCoreAdmissionEnabled();
  return (
    <PracticeSession
      problems={problems}
      startCourse={subject === "mathematics" ? undefined : subject}
      courseAdmission={
        subject !== "mathematics" && coursePracticeAdmissionEnabled(subject)
      }
      checkpointFeedbackEnabled={adaptive}
      adaptiveCoreEnabled={adaptive}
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
    />
  );
}

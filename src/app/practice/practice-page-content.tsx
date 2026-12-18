import { supervisedCourseAdmissionEnabled } from "../../modules/practice/server/supervised-course-admission";
import type { PracticeSubject } from "@/modules/practice/domain/practice-course";
import { coursePracticeStartEnabled } from "../../modules/practice/server/russian-practice-admission";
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

export function PracticePageContent({
  subject = "mathematics",
  workspaceCourse,
  resumeOnly,
  admissions,
}: {
  subject?: PracticeSubject;
  workspaceCourse?: PracticeSubject;
  resumeOnly?: boolean;
  admissions?: true;
}) {
  const problems = [
    getLearnerSafePracticeProblem(PRACTICE_SESSION_PROBLEM_IDS[0]),
    getLearnerSafePracticeProblem(PRACTICE_SESSION_PROBLEM_IDS[1]),
    getLearnerSafePracticeProblem(PRACTICE_SESSION_PROBLEM_IDS[2]),
  ] as const;

  const adaptive = adaptiveCoreAdmissionEnabled();
  return (
    <PracticeSession
      key={resumeOnly ? "resume" : "practice"}
      problems={problems}
      workspaceCourse={workspaceCourse}
      resumeOnly={resumeOnly}
      startCourse={subject === "mathematics" ? undefined : subject}
      admissions={admissions}
      courseAdmission={
        admissions
          ? supervisedCourseAdmissionEnabled(subject)
          : subject !== "mathematics" && coursePracticeStartEnabled(subject)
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

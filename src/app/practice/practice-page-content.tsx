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
import { canStartCatalogTask } from "../../modules/practice/server/task-catalog";
import { PracticeSession } from "@/modules/practice/ui/practice-session";

export function PracticePageContent({
  subject = "mathematics",
  workspaceCourse,
  resumeOnly,
  selectedProblemId,
  admissions,
}: {
  subject?: PracticeSubject;
  workspaceCourse?: PracticeSubject;
  resumeOnly?: boolean;
  selectedProblemId?: string;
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
      key={resumeOnly ? "resume" : (selectedProblemId ?? "practice")}
      selectedProblemId={selectedProblemId}
      problems={problems}
      workspaceCourse={workspaceCourse}
      resumeOnly={resumeOnly}
      startCourse={subject === "mathematics" ? undefined : subject}
      admissions={admissions}
      courseAdmission={
        selectedProblemId !== undefined
          ? canStartCatalogTask(subject)
          : admissions
            ? supervisedCourseAdmissionEnabled(subject)
            : subject !== "mathematics" && coursePracticeStartEnabled(subject)
      }
      checkpointFeedbackEnabled={adaptive}
      adaptiveCoreEnabled={adaptive}
      packs={selectedProblemId ? undefined : getLearnerSafePackProblems()}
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

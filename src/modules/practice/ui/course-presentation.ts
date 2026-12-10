import type { CorePracticePlan } from "../application/completed-practice-episode";
import type { PracticeSubject } from "../domain/practice-course";

export const courseCopy = {
  mathematics: { continue: "Продолжить математику", topic: "по математике" },
  russian: { continue: "Продолжить русский язык", topic: "по русскому языку" },
  informatics: { continue: "Продолжить информатику", topic: "по информатике" },
  literature: { continue: "Продолжить литературу", topic: "по литературе" },
} satisfies Record<PracticeSubject, { continue: string; topic: string }>;

export function plannedCourse(plan: CorePracticePlan | undefined) {
  return plan && "subject" in plan ? plan.subject : undefined;
}

export function visiblePracticeSubjects(
  russian: boolean,
  informatics: boolean,
  literature: boolean,
): PracticeSubject[] {
  const subjects: PracticeSubject[] = ["mathematics"];
  if (russian) subjects.push("russian");
  if (informatics) subjects.push("informatics");
  if (literature) subjects.push("literature");
  return subjects;
}

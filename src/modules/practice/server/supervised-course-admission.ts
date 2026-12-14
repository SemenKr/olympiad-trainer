import "server-only";
import { practiceEnvironment } from "./practice-environment";

import {
  isSupervisedCourseSubject,
  supervisedCourseRoutes,
} from "../domain/supervised-course-route";
import {
  expandedCoursePracticeEnabled,
  russianPracticeAdmissionEnabled,
} from "./russian-practice-admission";

export function supervisedCourseAdmissionEnabled(subject: unknown) {
  if (practiceEnvironment() === "production") return false;
  if (subject === "russian") return russianPracticeAdmissionEnabled();
  return (
    isSupervisedCourseSubject(subject) && expandedCoursePracticeEnabled(subject)
  );
}

export function visibleSupervisedCourseSubjects() {
  return (["russian", "informatics", "literature"] as const).filter(
    supervisedCourseAdmissionEnabled,
  );
}

export function supervisedCoursePlan(subject: unknown) {
  if (!isSupervisedCourseSubject(subject))
    throw new Error("Invalid supervised Practice course.");
  return supervisedCourseRoutes[subject].plan;
}

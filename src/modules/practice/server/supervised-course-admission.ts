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
  if (!isSupervisedCourseSubject(subject)) return false;
  const environment = practiceEnvironment();
  if (environment === "production" || environment === "closed") return false;
  if (
    environment === "preview" &&
    process.env.VERCEL_TARGET_ENV === "preview" &&
    process.env[`${subject.toUpperCase()}_SUPERVISED_HOSTED_ADMISSION`] ===
      "preview"
  )
    return true;
  if (subject === "russian") return russianPracticeAdmissionEnabled();
  return expandedCoursePracticeEnabled(subject);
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

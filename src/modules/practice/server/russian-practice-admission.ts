import "server-only";

import {
  readPracticeSubject,
  type CoursePracticeSubject,
} from "../domain/practice-course";
import { practiceEnvironment } from "./practice-environment";

// Only reviewed releases belong here. Preview flags never authorize publication.
const productionBanks: {
  russian: "closed" | "base";
  informatics: "closed" | "base" | "v2";
  literature: "closed" | "base" | "v2";
} = {
  russian: "closed",
  informatics: "closed",
  literature: "closed",
};

function courseBank(subject: CoursePracticeSubject) {
  const environment = practiceEnvironment();
  if (environment === "production")
    return Object.hasOwn(productionBanks, subject)
      ? productionBanks[subject]
      : "closed";
  if (environment === "closed") return "closed";

  const prefix = subject.toUpperCase();
  if (environment === "local") {
    if (process.env[`${prefix}_PRACTICE_TEST_ENABLED`] !== "true")
      return "closed";
    if (subject === "russian") return "rehearsal";
    return process.env[`${prefix}_BANK_V2_TEST_ENABLED`] === "true"
      ? "v2"
      : "base";
  }

  if (process.env[`${prefix}_PRACTICE_HOSTED_ADMISSION`] !== "preview")
    return "closed";
  return subject !== "russian" &&
    process.env.VERCEL_TARGET_ENV === "preview" &&
    process.env[`${prefix}_BANK_V2_HOSTED_ADMISSION`] === "preview"
    ? "v2"
    : "base";
}

export function coursePracticeAdmissionEnabled(subject: CoursePracticeSubject) {
  return courseBank(subject) !== "closed";
}

export function expandedCoursePracticeEnabled(subject: CoursePracticeSubject) {
  const bank = courseBank(subject);
  return bank === "v2" || bank === "rehearsal";
}

export function informaticsLearningQualityEnabled() {
  if (!informaticsPracticeAdmissionEnabled()) return false;
  switch (practiceEnvironment()) {
    case "local":
      return process.env.INFORMATICS_LEARNING_QUALITY_TEST_ENABLED === "true";
    case "preview":
      return (
        process.env.INFORMATICS_LEARNING_QUALITY_HOSTED_ADMISSION === "preview"
      );
    default:
      return false;
  }
}

export function russianPracticeAdmissionEnabled() {
  return coursePracticeAdmissionEnabled("russian");
}

export function informaticsPracticeAdmissionEnabled() {
  return coursePracticeAdmissionEnabled("informatics");
}

export function literaturePracticeAdmissionEnabled() {
  return coursePracticeAdmissionEnabled("literature");
}

export function readAdmittedCourse(grade: string, subject: string) {
  const course = readPracticeSubject(grade, subject);
  return course &&
    (course === "mathematics" || coursePracticeAdmissionEnabled(course))
    ? course
    : null;
}

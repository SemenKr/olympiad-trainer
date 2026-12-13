import "server-only";

import type { CoursePracticeSubject } from "../domain/practice-course";

export function coursePracticeAdmissionEnabled(subject: CoursePracticeSubject) {
  const prefix = subject.toUpperCase();
  if (process.env.VERCEL) {
    return (
      process.env.NODE_ENV === "production" &&
      process.env.VERCEL === "1" &&
      process.env.VERCEL_ENV === "preview" &&
      process.env[`${prefix}_PRACTICE_HOSTED_ADMISSION`] === "preview"
    );
  }

  return (
    process.env[`${prefix}_PRACTICE_TEST_ENABLED`] === "true" &&
    process.env.NODE_ENV !== "production"
  );
}

export function russianPracticeAdmissionEnabled() {
  return coursePracticeAdmissionEnabled("russian");
}

export function informaticsPracticeAdmissionEnabled() {
  return coursePracticeAdmissionEnabled("informatics");
}

export function informaticsLearningQualityEnabled() {
  if (!informaticsPracticeAdmissionEnabled()) return false;
  return process.env.VERCEL
    ? process.env.INFORMATICS_LEARNING_QUALITY_HOSTED_ADMISSION === "preview"
    : process.env.INFORMATICS_LEARNING_QUALITY_TEST_ENABLED === "true";
}

export function expandedCoursePracticeEnabled(subject: CoursePracticeSubject) {
  if (!coursePracticeAdmissionEnabled(subject)) return false;
  if (subject === "russian") {
    return (
      !process.env.VERCEL &&
      !process.env.VERCEL_ENV &&
      !process.env.VERCEL_TARGET_ENV
    );
  }

  const prefix = subject.toUpperCase();
  if (process.env.VERCEL) {
    return (
      process.env.VERCEL_TARGET_ENV === "preview" &&
      process.env[`${prefix}_BANK_V2_HOSTED_ADMISSION`] === "preview"
    );
  }

  return (
    !process.env.VERCEL_ENV &&
    !process.env.VERCEL_TARGET_ENV &&
    process.env[`${prefix}_BANK_V2_TEST_ENABLED`] === "true"
  );
}

export function literaturePracticeAdmissionEnabled() {
  return coursePracticeAdmissionEnabled("literature");
}

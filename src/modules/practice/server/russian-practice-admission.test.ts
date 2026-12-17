import { afterEach, expect, it, vi } from "vitest";

import {
  coursePracticeAdmissionEnabled,
  coursePracticeStartEnabled,
  expandedCoursePracticeEnabled,
  informaticsLearningQualityEnabled,
  informaticsPracticeAdmissionEnabled,
  literaturePracticeAdmissionEnabled,
  russianPracticeAdmissionEnabled,
} from "./russian-practice-admission";

vi.mock("server-only", () => ({}));

afterEach(() => vi.unstubAllEnvs());

it.each([
  ["production", "1", "preview", "preview", undefined, true],
  ["production", "1", "preview", undefined, undefined, false],
  ["production", "1", "preview", "true", "true", false],
  ["production", "1", undefined, "preview", "true", false],
  ["production", "0", "preview", "preview", "true", false],
  ["development", "1", "preview", "preview", "true", false],
  ["production", undefined, "preview", "preview", "true", false],
  ["development", undefined, undefined, undefined, "true", true],
  ["development", undefined, undefined, "preview", undefined, false],
] as const)(
  "evaluates admission with NODE_ENV=%s, VERCEL=%s, VERCEL_ENV=%s, hosted=%s, local=%s",
  (nodeEnv, vercel, vercelEnv, hostedAdmission, localAdmission, enabled) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("VERCEL", vercel);
    vi.stubEnv("VERCEL_ENV", vercelEnv);
    vi.stubEnv("RUSSIAN_PRACTICE_HOSTED_ADMISSION", hostedAdmission);
    vi.stubEnv("RUSSIAN_PRACTICE_TEST_ENABLED", localAdmission);

    vi.stubEnv("INFORMATICS_PRACTICE_HOSTED_ADMISSION", undefined);
    vi.stubEnv("INFORMATICS_PRACTICE_TEST_ENABLED", undefined);
    expect(russianPracticeAdmissionEnabled()).toBe(enabled);
    expect(informaticsPracticeAdmissionEnabled()).toBe(false);
    vi.stubEnv("INFORMATICS_PRACTICE_HOSTED_ADMISSION", hostedAdmission);
    vi.stubEnv("INFORMATICS_PRACTICE_TEST_ENABLED", localAdmission);
    expect(informaticsPracticeAdmissionEnabled()).toBe(enabled);

    vi.stubEnv("LITERATURE_PRACTICE_HOSTED_ADMISSION", undefined);
    vi.stubEnv("LITERATURE_PRACTICE_TEST_ENABLED", undefined);
    expect(literaturePracticeAdmissionEnabled()).toBe(false);
    vi.stubEnv("LITERATURE_PRACTICE_HOSTED_ADMISSION", hostedAdmission);
    vi.stubEnv("LITERATURE_PRACTICE_TEST_ENABLED", localAdmission);
    expect(literaturePracticeAdmissionEnabled()).toBe(enabled);

    vi.stubEnv("INFORMATICS_LEARNING_QUALITY_HOSTED_ADMISSION", undefined);
    vi.stubEnv("INFORMATICS_LEARNING_QUALITY_TEST_ENABLED", undefined);
    expect(informaticsLearningQualityEnabled()).toBe(false);
    vi.stubEnv("INFORMATICS_LEARNING_QUALITY_HOSTED_ADMISSION", "preview");
    vi.stubEnv("INFORMATICS_LEARNING_QUALITY_TEST_ENABLED", "true");
    expect(informaticsLearningQualityEnabled()).toBe(enabled);
  },
);

it.each(["informatics", "literature"] as const)(
  "requires both local gates and ignores local %s flags on Vercel",
  (subject) => {
    const prefix = subject.toUpperCase();
    const oldGate = `${prefix}_PRACTICE_TEST_ENABLED`;
    const newGate = `${prefix}_BANK_V2_TEST_ENABLED`;
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("VERCEL_TARGET_ENV", undefined);
    vi.stubEnv(`${prefix}_BANK_V2_HOSTED_ADMISSION`, undefined);
    vi.stubEnv(oldGate, "true");
    vi.stubEnv(newGate, undefined);
    expect(expandedCoursePracticeEnabled(subject)).toBe(false);
    vi.stubEnv(newGate, "true");
    expect(expandedCoursePracticeEnabled(subject)).toBe(true);
    expect(expandedCoursePracticeEnabled("russian")).toBe(false);
    vi.stubEnv(oldGate, undefined);
    expect(expandedCoursePracticeEnabled(subject)).toBe(false);
    vi.stubEnv(oldGate, "true");
    vi.stubEnv("NODE_ENV", "production");
    expect(expandedCoursePracticeEnabled(subject)).toBe(false);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_TARGET_ENV", "preview");
    vi.stubEnv(`${prefix}_PRACTICE_HOSTED_ADMISSION`, "preview");
    expect(coursePracticeAdmissionEnabled(subject)).toBe(true);
    expect(expandedCoursePracticeEnabled(subject)).toBe(false);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(expandedCoursePracticeEnabled(subject)).toBe(false);
  },
);

it("allows Russian expansion in local rehearsal while keeping Preview at baseline", () => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  vi.stubEnv("RUSSIAN_PRACTICE_TEST_ENABLED", undefined);
  expect(expandedCoursePracticeEnabled("russian")).toBe(false);
  vi.stubEnv("RUSSIAN_PRACTICE_TEST_ENABLED", "true");
  expect(expandedCoursePracticeEnabled("russian")).toBe(true);

  vi.stubEnv("VERCEL_TARGET_ENV", "preview");
  expect(expandedCoursePracticeEnabled("russian")).toBe(false);
  vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(expandedCoursePracticeEnabled("russian")).toBe(false);

  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_TARGET_ENV", "preview");
  vi.stubEnv("RUSSIAN_PRACTICE_HOSTED_ADMISSION", "preview");
  expect(coursePracticeAdmissionEnabled("russian")).toBe(true);
  expect(expandedCoursePracticeEnabled("russian")).toBe(false);
});

it.each(["informatics", "literature"] as const)(
  "admits %s V2 only with its own course and bank flags in Preview",
  (subject) => {
    const other = subject === "informatics" ? "literature" : "informatics";
    const prefix = subject.toUpperCase();
    const bank = `${prefix}_BANK_V2_HOSTED_ADMISSION`;
    const course = `${prefix}_PRACTICE_HOSTED_ADMISSION`;
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_TARGET_ENV", "preview");
    vi.stubEnv(course, "preview");
    vi.stubEnv(`${other.toUpperCase()}_PRACTICE_HOSTED_ADMISSION`, "preview");
    vi.stubEnv(`${other.toUpperCase()}_BANK_V2_HOSTED_ADMISSION`, undefined);
    vi.stubEnv("INFORMATICS_LEARNING_QUALITY_HOSTED_ADMISSION", "preview");
    for (const value of [undefined, "true", "production", "Preview"]) {
      vi.stubEnv(bank, value);
      expect(expandedCoursePracticeEnabled(subject)).toBe(false);
    }
    vi.stubEnv(bank, "preview");
    expect(expandedCoursePracticeEnabled(subject)).toBe(true);
    expect(expandedCoursePracticeEnabled(other)).toBe(false);
    vi.stubEnv("RUSSIAN_PRACTICE_HOSTED_ADMISSION", "preview");
    vi.stubEnv("RUSSIAN_BANK_V2_HOSTED_ADMISSION", "preview");
    expect(expandedCoursePracticeEnabled("russian")).toBe(false);
    vi.stubEnv(course, undefined);
    expect(expandedCoursePracticeEnabled(subject)).toBe(false);
    vi.stubEnv(course, "preview");
    for (const target of ["production", "staging", undefined]) {
      vi.stubEnv("VERCEL_TARGET_ENV", target);
      expect(expandedCoursePracticeEnabled(subject)).toBe(false);
    }
    vi.stubEnv("VERCEL_TARGET_ENV", "preview");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(expandedCoursePracticeEnabled(subject)).toBe(false);
  },
);

it.each(["russian", "informatics", "literature"] as const)(
  "admits the reviewed %s bank in Production and rejects mixed deployment markers",
  (subject) => {
    const prefix = subject.toUpperCase();
    vi.stubEnv(`${prefix}_PRACTICE_TEST_ENABLED`, "true");
    vi.stubEnv(`${prefix}_BANK_V2_TEST_ENABLED`, "true");
    vi.stubEnv(`${prefix}_PRACTICE_HOSTED_ADMISSION`, "preview");
    vi.stubEnv(`${prefix}_BANK_V2_HOSTED_ADMISSION`, "preview");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("VERCEL_TARGET_ENV", "production");
    expect(coursePracticeAdmissionEnabled(subject)).toBe(false);
    vi.stubEnv("VERCEL_TARGET_ENV", undefined);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(coursePracticeAdmissionEnabled(subject)).toBe(false);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_TARGET_ENV", "production");
    expect(coursePracticeAdmissionEnabled(subject)).toBe(false);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(coursePracticeAdmissionEnabled(subject)).toBe(true);
    expect(expandedCoursePracticeEnabled(subject)).toBe(true);
    expect(informaticsLearningQualityEnabled()).toBe(false);
  },
);

it("pauses new starts without closing the course or another subject", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_TARGET_ENV", "production");
  vi.stubEnv("RUSSIAN_PRACTICE_PRODUCTION_PAUSED", "true");
  expect(coursePracticeStartEnabled("russian")).toBe(false);
  expect(coursePracticeAdmissionEnabled("russian")).toBe(true);
  expect(coursePracticeStartEnabled("informatics")).toBe(true);
  expect(coursePracticeStartEnabled("literature")).toBe(true);
});

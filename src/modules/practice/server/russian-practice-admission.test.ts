import { afterEach, expect, it, vi } from "vitest";

import {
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
  ["production", "1", "production", "preview", "true", false],
  ["production", "1", "production", "production", "true", false],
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
  },
);

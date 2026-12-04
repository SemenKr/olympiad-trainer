import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { adaptiveCoreAdmissionEnabled } from "./adaptive-core-admission";

describe("adaptive core admission", () => {
  it.each([
    {},
    { NODE_ENV: "production" },
    { ADAPTIVE_CORE_V2_ENABLED: "true", NODE_ENV: "production" },
    { ADAPTIVE_CORE_V2_ENABLED: "true", VERCEL: "1", VERCEL_ENV: "production" },
    { ADAPTIVE_CORE_V2_ENABLED: "true", VERCEL_ENV: "preview" },
    { ADAPTIVE_CORE_V2_ENABLED: "true", VERCEL: "1" },
    { ADAPTIVE_CORE_V2_ENABLED: "true", ADAPTIVE_RELEASE_MODE: "rollback" },
  ] as const)("keeps admission off for %j", (env) => {
    expect(adaptiveCoreAdmissionEnabled(env)).toBe(false);
  });

  it.each([
    { ADAPTIVE_CORE_V2_ENABLED: "true", NODE_ENV: "development" },
    {
      ADAPTIVE_CORE_V2_ENABLED: "true",
      NODE_ENV: "production",
      VERCEL: "1",
      VERCEL_ENV: "preview",
    },
  ] as const)("allows explicit local or Preview QA for %j", (env) => {
    expect(adaptiveCoreAdmissionEnabled(env)).toBe(true);
  });
});

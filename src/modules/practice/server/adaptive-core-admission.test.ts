import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { adaptiveCoreAdmissionEnabled } from "./adaptive-core-admission";

describe("adaptive core admission", () => {
  it.each([
    {},
    {
      NODE_ENV: "test",
      ADAPTIVE_CORE_V2_ENABLED: "true",
      VERCEL_TARGET_ENV: "production",
    },
    {
      NODE_ENV: "production",
      VERCEL: "1",
      VERCEL_ENV: "production",
      VERCEL_TARGET_ENV: "preview",
      ADAPTIVE_CORE_V2_PRODUCTION_ENABLED: "true",
    },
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

  it("uses only the separately scoped Production flag and keeps rollback authoritative", () => {
    const production = {
      NODE_ENV: "production",
      VERCEL: "1",
      VERCEL_ENV: "production",
    } as const;
    expect(adaptiveCoreAdmissionEnabled(production)).toBe(false);
    expect(
      adaptiveCoreAdmissionEnabled({
        ...production,
        ADAPTIVE_CORE_V2_ENABLED: "true",
      }),
    ).toBe(false);
    const optedIn = {
      ...production,
      ADAPTIVE_CORE_V2_PRODUCTION_ENABLED: "true",
    } as const;
    expect(adaptiveCoreAdmissionEnabled(optedIn)).toBe(true);
    expect(
      adaptiveCoreAdmissionEnabled({
        ...optedIn,
        ADAPTIVE_RELEASE_MODE: "rollback",
      }),
    ).toBe(false);
    expect(
      adaptiveCoreAdmissionEnabled({ ...optedIn, VERCEL: undefined }),
    ).toBe(false);
    expect(
      adaptiveCoreAdmissionEnabled({ ...optedIn, VERCEL_ENV: "preview" }),
    ).toBe(false);
  });
});

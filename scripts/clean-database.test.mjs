import { expect, it } from "vitest";
import { cleanTarget } from "./clean-database.mjs";

const host = "ep-clean-example.us-east-1.aws.neon.tech";
const env = {
  MIGRATION_TARGET: "production",
  MIGRATION_PHASE: "contract",
  PRODUCTION_DATABASE_HOST: host,
  PRODUCTION_DATABASE_NAME: "ot_learning",
  RELEASE_RECOVERY_POINT_ID: "fixture",
  RELEASE_OLD_WRITERS_RETIRED: "confirmed",
  RELEASE_WRITER_DENY_ID: "fixture",
  DATABASE_MIGRATION_URL: `postgresql://owner:fixture@${host}/ot_learning?sslmode=verify-full`,
  DATABASE_URL: `postgresql://ot_learning_runtime:fixture@${host.replace(".", "-pooler.")}/ot_learning?sslmode=verify-full`,
};

it("pins direct owner and limited pooled runtime to the same clean endpoint", () => {
  expect(cleanTarget(env)).toBe(env.DATABASE_MIGRATION_URL);
  expect(cleanTarget(env, true)).toBe(env.DATABASE_URL);
});

it.each([
  { MIGRATION_TARGET: "preview" },
  { MIGRATION_PHASE: "expand" },
  { RELEASE_WRITER_DENY_ID: "" },
  { RELEASE_RECOVERY_POINT_ID: "" },
  { RELEASE_OLD_WRITERS_RETIRED: "" },
  { DATABASE_MIGRATION_URL: env.DATABASE_MIGRATION_URL + "&options=x" },
  {
    DATABASE_MIGRATION_URL: env.DATABASE_MIGRATION_URL.replace(
      "verify-full",
      "disable",
    ),
  },
  {
    DATABASE_MIGRATION_URL: env.DATABASE_MIGRATION_URL.replace(
      host,
      "ep-green-breeze-b83kwqyf.c-14.us-east-1.aws.neon.tech",
    ),
    PRODUCTION_DATABASE_HOST:
      "ep-green-breeze-b83kwqyf.c-14.us-east-1.aws.neon.tech",
  },
  { DATABASE_URL: env.DATABASE_MIGRATION_URL },
  { DATABASE_URL: env.DATABASE_URL.replace("ot_learning?", "neondb?") },
  { DATABASE_URL: env.DATABASE_URL.replace("ep-clean", "ep-preview") },
  { DATABASE_URL: env.DATABASE_URL + "&sslmode=disable" },
  { DATABASE_URL: env.DATABASE_URL + "&user=owner" },
])("rejects mismatched target, role or authorization %o", (change) => {
  const inputs = { ...env, ...change };
  expect(() => {
    cleanTarget(inputs);
    cleanTarget(inputs, true);
  }).toThrow();
});

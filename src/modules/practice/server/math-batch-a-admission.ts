import "server-only";

export function mathBatchARehearsalEnabled() {
  return (
    process.env.MATH_BATCH_A_TEST_ENABLED === "true" &&
    (process.env.NODE_ENV === "development" ||
      process.env.NODE_ENV === "test") &&
    !process.env.VERCEL &&
    !process.env.VERCEL_ENV &&
    !process.env.VERCEL_TARGET_ENV
  );
}

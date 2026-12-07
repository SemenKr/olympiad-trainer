import "server-only";

export function russianPracticeAdmissionEnabled() {
  if (process.env.VERCEL) {
    return (
      process.env.NODE_ENV === "production" &&
      process.env.VERCEL === "1" &&
      process.env.VERCEL_ENV === "preview" &&
      process.env.RUSSIAN_PRACTICE_HOSTED_ADMISSION === "preview"
    );
  }

  return (
    process.env.RUSSIAN_PRACTICE_TEST_ENABLED === "true" &&
    process.env.NODE_ENV !== "production"
  );
}

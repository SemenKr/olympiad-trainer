import "server-only";

// Local rehearsal is explicit. Hosted admission has a separate release decision.
export function russianPracticeAdmissionEnabled() {
  return (
    process.env.RUSSIAN_PRACTICE_TEST_ENABLED === "true" &&
    process.env.NODE_ENV !== "production" &&
    !process.env.VERCEL
  );
}

import "server-only";

export function practiceEnvironment(
  env: Partial<NodeJS.ProcessEnv> = process.env,
) {
  const { NODE_ENV, VERCEL, VERCEL_ENV, VERCEL_TARGET_ENV } = env;
  if (
    (NODE_ENV === "development" || NODE_ENV === "test") &&
    !VERCEL &&
    !VERCEL_ENV &&
    !VERCEL_TARGET_ENV
  )
    return "local";

  if (
    NODE_ENV === "production" &&
    VERCEL === "1" &&
    (VERCEL_ENV === "preview" || VERCEL_ENV === "production") &&
    (VERCEL_TARGET_ENV === undefined || VERCEL_TARGET_ENV === VERCEL_ENV)
  )
    return VERCEL_ENV;
  return "closed";
}

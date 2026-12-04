import "server-only";

type AdmissionEnvironment = Partial<
  Pick<
    NodeJS.ProcessEnv,
    | "ADAPTIVE_CORE_V2_ENABLED"
    | "ADAPTIVE_RELEASE_MODE"
    | "VERCEL"
    | "VERCEL_ENV"
    | "NODE_ENV"
  >
>;

export function adaptiveCoreAdmissionEnabled(
  env: AdmissionEnvironment = process.env,
): boolean {
  if (
    env.ADAPTIVE_CORE_V2_ENABLED !== "true" ||
    env.ADAPTIVE_RELEASE_MODE === "rollback" ||
    env.VERCEL_ENV === "production"
  )
    return false;

  if (env.VERCEL_ENV === "preview") return env.VERCEL === "1";
  return !env.VERCEL && env.NODE_ENV !== "production";
}

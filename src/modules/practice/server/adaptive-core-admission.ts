import "server-only";
import { practiceEnvironment } from "./practice-environment";

export function adaptiveCoreAdmissionEnabled(
  env: Partial<NodeJS.ProcessEnv> = process.env,
): boolean {
  if (env.ADAPTIVE_RELEASE_MODE === "rollback") return false;
  const environment = practiceEnvironment(env);
  if (environment === "production")
    return env.ADAPTIVE_CORE_V2_PRODUCTION_ENABLED === "true";
  return (
    (environment === "local" || environment === "preview") &&
    env.ADAPTIVE_CORE_V2_ENABLED === "true"
  );
}

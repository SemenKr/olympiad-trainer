import "server-only";
import { practiceEnvironment } from "./practice-environment";

export function mathBatchARehearsalEnabled() {
  return (
    process.env.MATH_BATCH_A_TEST_ENABLED === "true" &&
    practiceEnvironment() === "local"
  );
}

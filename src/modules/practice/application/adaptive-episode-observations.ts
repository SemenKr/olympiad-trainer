import { isAdaptiveObservationEligible } from "../domain/adaptive-content";
import { validateCompletedEpisode } from "./completed-practice-episode";

// Input is a retained episode selected through the learner's Finish receipt.
// Null lets the caller distinguish an invalid record from eligible empty evidence.
export function readAdaptiveEpisodeObservations(mode: unknown, facts: unknown) {
  const episode = validateCompletedEpisode(mode, facts);
  if (!episode) return null;
  if (mode === "review") return [];
  const planVersion = episode.version === 2 ? episode.plan.version : undefined;
  return episode.problems.filter(({ problemId }) =>
    isAdaptiveObservationEligible(problemId, planVersion),
  );
}

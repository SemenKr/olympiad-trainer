import {
  CORE_EPISODE_PROBLEM_IDS,
  validateCompletedEpisode,
} from "./completed-practice-episode";

export function isEligibleReviewSource(mode: unknown, facts: unknown): boolean {
  const episode =
    mode === "core" ? validateCompletedEpisode(mode, facts) : null;
  if (
    !episode ||
    episode.problems.length !==
      (episode.version === 2
        ? episode.plan.problemIds.length
        : CORE_EPISODE_PROBLEM_IDS.length)
  )
    return false;

  const carrier =
    episode.version === 2 && episode.plan.version === 2
      ? episode.problems.find((fact) => fact.problemId === "coinciding-seats")
      : episode.problems[0];
  return (
    carrier?.problemId === "coinciding-seats" &&
    carrier.outcome === "eventually-correct" &&
    !carrier.solutionExposed
  );
}

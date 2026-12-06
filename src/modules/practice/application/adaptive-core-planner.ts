import {
  ADAPTIVE_CONTENT,
  ADAPTIVE_CONTENT_RELATIONSHIPS,
  type AdaptiveCapability,
  type AdaptiveContentProblemId,
} from "../domain/adaptive-content";
import type {
  CompletedPracticeProblemFact,
  CorePracticePlan,
} from "./completed-practice-episode";
import { SOCK_REASONING_CHECKPOINT_ID } from "./reasoning-checkpoint";

const problemIds = Object.keys(ADAPTIVE_CONTENT) as AdaptiveContentProblemId[];
const recentEpisodeCount = 3;

type FocusReason = "unresolved" | "hinted" | "checkpoint" | "clean-answer";
type FocusSource = Readonly<{
  problemId: AdaptiveContentProblemId;
  reason: FocusReason;
  episodeIndex: number;
  checkpointId?: string;
}>;

function focusReason(fact: CompletedPracticeProblemFact): FocusReason | null {
  if (
    fact.outcome === "incorrect-only" ||
    fact.checkpoint?.outcome === "incorrect" ||
    fact.solutionExposed
  ) {
    return "unresolved";
  }
  if (fact.hintLevelsExposed.length > 0) return "hinted";
  if (fact.checkpoint?.outcome === "correct") return "checkpoint";
  return fact.validSubmissionCount === 1 ? "clean-answer" : null;
}

function observeEpisodes(
  episodes: readonly (readonly CompletedPracticeProblemFact[])[],
) {
  const lastSeen = new Map<AdaptiveContentProblemId, number>();
  const latestAttempt = new Map<AdaptiveContentProblemId, number>();
  const sources: FocusSource[] = [];

  for (const [episodeIndex, episode] of episodes.entries()) {
    for (const fact of episode) {
      if (!Object.hasOwn(ADAPTIVE_CONTENT, fact.problemId)) continue;
      const problemId = fact.problemId as AdaptiveContentProblemId;
      if (!lastSeen.has(problemId)) lastSeen.set(problemId, episodeIndex);
      if (
        fact.skipped ||
        fact.outcome === "no-valid-submissions" ||
        latestAttempt.has(problemId)
      ) {
        continue;
      }

      latestAttempt.set(problemId, episodeIndex);
      const reason = focusReason(fact);
      if (reason) {
        sources.push({
          problemId,
          reason,
          episodeIndex,
          checkpointId: fact.checkpoint?.checkpointId,
        });
      }
    }
  }
  return { lastSeen, sources, latestAttempt };
}

function findReinforcement(
  sources: readonly FocusSource[],
  candidates: readonly AdaptiveContentProblemId[],
  reason: "unresolved" | "hinted",
): AdaptiveContentProblemId | undefined {
  for (const source of sources) {
    if (source.reason !== reason) continue;
    const exactTarget = candidates.find((candidate) =>
      ADAPTIVE_CONTENT_RELATIONSHIPS.some(
        (edge) =>
          edge.kind === "reinforcement" &&
          edge.from === source.problemId &&
          edge.to === candidate,
      ),
    );
    const target =
      exactTarget ??
      candidates.find(
        (candidate) =>
          candidate !== source.problemId &&
          ADAPTIVE_CONTENT[candidate].primary ===
            ADAPTIVE_CONTENT[source.problemId].primary,
      );
    if (target) return target;
  }
}

function findTransfer(
  sources: readonly FocusSource[],
  candidates: readonly AdaptiveContentProblemId[],
  reason: "checkpoint" | "clean-answer",
  latestAttempt: ReadonlyMap<AdaptiveContentProblemId, number>,
): AdaptiveContentProblemId | undefined {
  for (const source of sources) {
    if (source.reason !== reason) continue;
    const target = candidates.find(
      (candidate) =>
        (latestAttempt.get(candidate) ?? Infinity) > source.episodeIndex &&
        ADAPTIVE_CONTENT_RELATIONSHIPS.some(
          (edge) =>
            edge.kind === "transfer" &&
            edge.from === source.problemId &&
            edge.to === candidate &&
            // The sock checkpoint checks a bound on failure. The age checkpoint
            // checks the youngest's lower bound, while its edge uses factor pairs.
            (reason === "clean-answer" ||
              (source.checkpointId === SOCK_REASONING_CHECKPOINT_ID &&
                edge.to === "parrots-guaranteed-colors")),
        ),
    );
    if (target) return target;
  }
}

export function composeAdaptiveCorePlan(
  length: 3 | 5 | 10,
  episodes: readonly (readonly CompletedPracticeProblemFact[])[],
  finishCount: number,
): CorePracticePlan {
  const { lastSeen, sources, latestAttempt } = observeEpisodes(episodes);
  // If the learner repeatedly stops after one attempt, alternate focused
  // starts with an ordinary breadth-first start to keep the bank reachable.
  const breadthStart =
    finishCount % 2 === 0 &&
    episodes.length >= 2 &&
    episodes
      .slice(0, 2)
      .every(
        (episode) =>
          episode.length === 1 &&
          !episode[0].skipped &&
          episode[0].outcome !== "no-valid-submissions",
      );
  const rotation =
    (breadthStart ? Math.floor(finishCount / 2) : finishCount) %
    problemIds.length;
  const rotatedIds = [
    ...problemIds.slice(rotation),
    ...problemIds.slice(0, rotation),
  ];
  // Unseen IDs rank ahead of retained exposures. Stable sort preserves the
  // Finish-count rotation among IDs with the same recency.
  const rankedIds = rotatedIds.sort(
    (left, right) =>
      (lastSeen.get(right) ?? episodes.length) -
      (lastSeen.get(left) ?? episodes.length),
  );
  const isFresh = (id: AdaptiveContentProblemId) =>
    (lastSeen.get(id) ?? recentEpisodeCount) >= recentEpisodeCount;
  const freshIds = rankedIds.filter(isFresh);
  const focus =
    findReinforcement(sources, freshIds, "unresolved") ??
    findReinforcement(sources, rankedIds, "unresolved") ??
    findReinforcement(sources, freshIds, "hinted") ??
    findReinforcement(sources, rankedIds, "hinted") ??
    findTransfer(sources, freshIds, "checkpoint", latestAttempt) ??
    findTransfer(sources, freshIds, "clean-answer", latestAttempt) ??
    findTransfer(sources, rankedIds, "checkpoint", latestAttempt) ??
    findTransfer(sources, rankedIds, "clean-answer", latestAttempt);

  const first = breadthStart ? rankedIds[0] : focus;
  const selected: AdaptiveContentProblemId[] = first ? [first] : [];
  const capabilities = new Set<AdaptiveCapability>(
    selected.map((id) => ADAPTIVE_CONTENT[id].primary),
  );
  for (const id of rankedIds) {
    if (selected.length === length) break;
    const capability = ADAPTIVE_CONTENT[id].primary;
    if (capabilities.has(capability)) continue;
    selected.push(id);
    capabilities.add(capability);
  }

  const remaining = rankedIds.filter((id) => !selected.includes(id));
  while (selected.length < length && remaining.length > 0) {
    const previous = ADAPTIVE_CONTENT[selected[selected.length - 1]].primary;
    const allowRecent = !isFresh(remaining[0]);
    // Alternate skills within the best available recency tier.
    const alternate = remaining.findIndex(
      (id) =>
        (allowRecent || isFresh(id)) &&
        ADAPTIVE_CONTENT[id].primary !== previous,
    );
    const [next] = remaining.splice(alternate < 0 ? 0 : alternate, 1);
    selected.push(next);
  }

  return { version: 2, problemIds: selected };
}

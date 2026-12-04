import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../modules/practice/server/learner-identity", () => ({
  resolveExpectedLearnerFromCookie: vi.fn(async () => ({})),
}));
vi.mock("server-only", () => ({}));
vi.mock("../../modules/practice/server/adaptive-core-admission", () => ({
  adaptiveCoreAdmissionEnabled: vi.fn(),
}));
vi.mock("../../modules/simulation/server/assistance-guard", () => ({
  requireSimulationAssistanceAllowed: vi.fn(),
}));

import { resolveExpectedLearnerFromCookie } from "../../modules/practice/server/learner-identity";
import {
  BROTHERS_REASONING_CHECKPOINT_ID,
  PAGES_REASONING_CHECKPOINT_ID,
  PARROTS_REASONING_CHECKPOINT_ID,
  SOCK_REASONING_CHECKPOINT_ID,
  TABLE_REASONING_CHECKPOINT_ID,
} from "../../modules/practice/application/reasoning-checkpoint";
import { adaptiveCoreAdmissionEnabled } from "../../modules/practice/server/adaptive-core-admission";
import { requireSimulationAssistanceAllowed } from "../../modules/simulation/server/assistance-guard";
import {
  readCheckpointFeedback as readForOwner,
  revealCheckpointReinforcementSolution as revealForOwner,
} from "./checkpoint-feedback-actions";

const owner = {
  learnerId: "00000000-0000-4000-8000-000000000001",
  generation: "0",
};
const readCheckpointFeedback = (
  id: unknown,
  observation: unknown,
  summary: unknown,
) => readForOwner(id, observation, summary, owner);
const revealCheckpointReinforcementSolution = (
  id: unknown,
  observation: unknown,
  summary: unknown,
) => revealForOwner(id, observation, summary, owner);

const sockProblemId = "guaranteed-sock-pair";
const sockObservation = {
  checkpointId: SOCK_REASONING_CHECKPOINT_ID,
  selectedOptionId: "B",
  outcome: "incorrect",
  validSubmissionCountAtSubmit: 1,
};
const correctSummary = {
  outcome: "eventually-correct",
  validSubmissionCount: 1,
  hintExposures: [],
  solutionExposure: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(adaptiveCoreAdmissionEnabled).mockReturnValue(true);
});

describe("checkpoint feedback actions", () => {
  it.each([
    [sockProblemId, SOCK_REASONING_CHECKPOINT_ID],
    ["table-impossible-sums", TABLE_REASONING_CHECKPOINT_ID],
    ["brothers-ages-products", BROTHERS_REASONING_CHECKPOINT_ID],
    ["parrots-guaranteed-colors", PARROTS_REASONING_CHECKPOINT_ID],
    ["pages-without-digit-one", PAGES_REASONING_CHECKPOINT_ID],
  ])(
    "returns distinct corrections for incorrect choices on %s",
    async (problemId, checkpointId) => {
      const feed = (selectedOptionId: string) =>
        readCheckpointFeedback(
          problemId,
          { ...sockObservation, checkpointId, selectedOptionId },
          correctSummary,
        );
      const [optionB, optionC] = await Promise.all([feed("B"), feed("C")]);

      expect(optionB.correction).toBeTruthy();
      expect(optionC.correction).toBeTruthy();
      expect(optionB.correction).not.toBe(optionC.correction);
      if (problemId !== sockProblemId) {
        expect(Object.keys(optionB)).toEqual(["correction"]);
        expect(Object.keys(optionC)).toEqual(["correction"]);
      }
      await expect(feed("A")).rejects.toThrow();
    },
  );

  it("keeps the worked exercise out of the correction response", async () => {
    const feedback = await readCheckpointFeedback(
      sockProblemId,
      sockObservation,
      correctSummary,
    );
    expect(Object.keys(feedback)).toEqual(["correction", "example"]);
    expect(feedback.example).toContain("В мешке 12 жетонов");
    expect(JSON.stringify(feedback)).not.toContain("Ответ: 6");
    await expect(
      revealCheckpointReinforcementSolution(
        sockProblemId,
        sockObservation,
        correctSummary,
      ),
    ).resolves.toContain("Ответ: 6.");
    await expect(
      revealCheckpointReinforcementSolution(
        "table-impossible-sums",
        { ...sockObservation, checkpointId: TABLE_REASONING_CHECKPOINT_ID },
        correctSummary,
      ),
    ).rejects.toThrow();
  });

  it.each([
    ["wrong carrier", "table-impossible-sums", sockObservation, correctSummary],
    ["missing observation", sockProblemId, null, correctSummary],
    [
      "unlisted option",
      sockProblemId,
      { ...sockObservation, selectedOptionId: "D" },
      correctSummary,
    ],
    [
      "non-incorrect choice",
      sockProblemId,
      { ...sockObservation, outcome: "correct" },
      correctSummary,
    ],
    [
      "count before first submission",
      sockProblemId,
      { ...sockObservation, validSubmissionCountAtSubmit: 0 },
      correctSummary,
    ],
    [
      "count beyond last submission",
      sockProblemId,
      { ...sockObservation, validSubmissionCountAtSubmit: 2 },
      correctSummary,
    ],
    [
      "malformed summary",
      sockProblemId,
      sockObservation,
      { ...correctSummary, validSubmissionCount: Number.NaN },
    ],
    [
      "incorrect task answer",
      sockProblemId,
      sockObservation,
      { ...correctSummary, outcome: "incorrect-only" },
    ],
    [
      "original solution exposure",
      sockProblemId,
      sockObservation,
      { ...correctSummary, solutionExposure: {} },
    ],
  ])(
    "rejects %s at both boundaries",
    async (_case, problemId, observation, summary) => {
      await expect(
        readCheckpointFeedback(problemId, observation, summary),
      ).rejects.toThrow();
      await expect(
        revealCheckpointReinforcementSolution(problemId, observation, summary),
      ).rejects.toThrow();
    },
  );

  it("rejects stale checkpoint feedback read and reveal when the owner lease changes", async () => {
    const resolveOwner = vi.mocked(resolveExpectedLearnerFromCookie);
    resolveOwner.mockRejectedValueOnce(new Error("Owner changed"));
    await expect(
      readCheckpointFeedback(sockProblemId, sockObservation, correctSummary),
    ).rejects.toThrow("Owner changed");
    resolveOwner.mockRejectedValueOnce(new Error("Owner changed"));
    await expect(
      revealCheckpointReinforcementSolution(
        sockProblemId,
        sockObservation,
        correctSummary,
      ),
    ).rejects.toThrow("Owner changed");
  });

  it("closes both boundaries when admission is disabled", async () => {
    vi.mocked(adaptiveCoreAdmissionEnabled).mockReturnValue(false);
    await expect(
      readCheckpointFeedback(sockProblemId, sockObservation, correctSummary),
    ).rejects.toThrow();
    await expect(
      revealCheckpointReinforcementSolution(
        sockProblemId,
        sockObservation,
        correctSummary,
      ),
    ).rejects.toThrow();
    expect(requireSimulationAssistanceAllowed).not.toHaveBeenCalled();
  });

  it("checks Simulation assistance on both reads", async () => {
    vi.mocked(requireSimulationAssistanceAllowed).mockRejectedValue(
      new Error("Simulation active"),
    );
    await expect(
      readCheckpointFeedback(sockProblemId, sockObservation, correctSummary),
    ).rejects.toThrow("Simulation active");
    await expect(
      revealCheckpointReinforcementSolution(
        sockProblemId,
        sockObservation,
        correctSummary,
      ),
    ).rejects.toThrow("Simulation active");
    expect(requireSimulationAssistanceAllowed).toHaveBeenNthCalledWith(
      1,
      sockProblemId,
    );
    expect(requireSimulationAssistanceAllowed).toHaveBeenNthCalledWith(
      2,
      sockProblemId,
    );
  });
});

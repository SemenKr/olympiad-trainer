import { beforeEach, describe, expect, it, vi } from "vitest";
import { installImmediatePracticeSessionLock } from "./practice-session-lock.test-helper";

vi.mock("../../../app/practice/checkpoint-feedback-actions", () => ({
  readCheckpointFeedback: vi.fn(),
  revealCheckpointReinforcementSolution: vi.fn(),
}));
vi.mock("../../../app/practice/knowledge-support-actions", () => ({
  readKnowledgeSupport: vi.fn(async () => null),
  readKnowledgeSupportEligibility: vi.fn(async () => false),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/app/practice/actions", () => ({
  revealPracticeHint: vi.fn(),
  revealPracticeSolution: vi.fn(),
  submitPracticeAnswer: vi.fn(),
}));
vi.mock("../../../app/progress/actions", () => ({
  importBrowserProgressEvidence: vi.fn(async () => {}),
  persistPracticeFinishEvidence: vi.fn(async () => {}),
}));

import {
  finishPractice,
  getPracticeSummary,
  recordAnswerResult,
  startPractice,
} from "../application/practice-state";
import { SOCK_REASONING_CHECKPOINT_ID } from "../application/reasoning-checkpoint";
import { createMultipleChoiceSetAnswerState } from "./multiple-choice-set-answer-state";
import { createShortNumericAnswerState } from "./short-numeric-answer-state";
import {
  completePracticeSession,
  completeServerBackedPracticeSession,
  createPracticeSessionSnapshot,
  PRACTICE_LATEST_COMPLETED_STORAGE_KEY,
  PRACTICE_SESSION_STORAGE_KEY,
  readLatestCompletedResults,
  readVerifiedLatestCompletedResults,
  readPracticeSessionSnapshot,
  saveLatestCompletedResults,
  saveNoNextPracticeSessionSnapshot,
  savePracticeSessionSnapshot,
  validateLatestCompletedResults,
} from "./practice-session-storage";
import {
  finishPracticeSessionAndNavigate,
  savePracticeSessionWhileActive,
} from "./practice-session";
import {
  advanceTwoProblemSession,
  startTwoProblemSession,
  type PracticeSessionResult,
} from "./two-problem-session-state";
import type { NoNextPracticeSessionState as NoNextTwoProblemSessionState } from "./fixed-practice-session-state";

beforeEach(installImmediatePracticeSessionLock);

const problems = [
  { id: "coinciding-seats", title: "Совпадающие места" },
  { id: "guaranteed-sock-pair", title: "Носки в пакете" },
  { id: "table-impossible-sums", title: "Невозможные суммы" },
] as const;

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

async function seedActiveSnapshot(
  session: Parameters<typeof savePracticeSessionSnapshot>[0],
  answer: Parameters<typeof savePracticeSessionSnapshot>[1],
  storage: Storage,
) {
  expect(
    await createPracticeSessionSnapshot(
      {
        sessionId: session.sessionId,
        activeProblemIndex: 0,
        completedResults: [],
      },
      createShortNumericAnswerState(),
      storage,
    ),
  ).toBe(true);
  expect(await savePracticeSessionSnapshot(session, answer, storage)).toBe(
    true,
  );
}

async function seedNoNextSnapshot(
  session: NoNextTwoProblemSessionState,
  storage: Storage,
) {
  expect(
    await createPracticeSessionSnapshot(
      {
        sessionId: session.sessionId,
        activeProblemIndex: 0,
        completedResults: [],
      },
      createShortNumericAnswerState(),
      storage,
    ),
  ).toBe(true);
  expect(await saveNoNextPracticeSessionSnapshot(session, storage)).toBe(true);
}

function result(
  index: 0 | 1 | 2,
  outcome: "no-valid-submissions" | "incorrect-only" | "eventually-correct",
  skipped = false,
): PracticeSessionResult {
  const practice =
    outcome === "no-valid-submissions"
      ? startPractice()
      : recordAnswerResult(startPractice(), {
          status: outcome === "eventually-correct" ? "correct" : "incorrect",
          normalizedAnswer: "17",
        });
  return {
    problemId: problems[index].id,
    problemTitle: problems[index].title,
    summary: getPracticeSummary(finishPractice(practice)),
    ...(skipped ? { taskOutcome: "skipped" as const } : {}),
  };
}

describe("latest completed Practice storage", () => {
  it("keeps a locally finalized Finish pending until an authenticated replay acknowledges it", async () => {
    const storage = memoryStorage();
    const session = startTwoProblemSession();
    const answer = createShortNumericAnswerState();
    const results = [result(0, "no-valid-submissions")];
    expect(await createPracticeSessionSnapshot(session, answer, storage)).toBe(
      true,
    );
    const pendingKey = "olympiad-trainer:practice-progress-finish-pending";
    const requestKey = "olympiad-trainer:practice-server-finish-request";
    const failingCleanup = {
      ...storage,
      removeItem: (key: string) => {
        if (key === pendingKey) throw new Error("Cleanup unavailable");
        storage.removeItem(key);
      },
    };
    expect(
      await completeServerBackedPracticeSession(
        session,
        answer,
        results,
        failingCleanup,
        async () => {},
      ),
    ).toBe("reconciliation-pending");
    expect(storage.getItem(PRACTICE_SESSION_STORAGE_KEY)).toBeNull();
    const exactRequest = storage.getItem(requestKey);
    expect(exactRequest).not.toBeNull();
    const replay = vi.fn(async () => {
      throw new Error("Action unavailable");
    });
    expect(
      await completeServerBackedPracticeSession(
        session,
        answer,
        results,
        storage,
        replay,
      ),
    ).toBe("outcome-unknown");
    expect(replay).toHaveBeenCalledOnce();
    expect(storage.getItem(requestKey)).toBe(exactRequest);
    expect(
      await completeServerBackedPracticeSession(
        session,
        answer,
        results,
        storage,
        async () => {},
      ),
    ).toBe("completed");
    expect(storage.getItem(requestKey)).toBeNull();
  });
  it("blocks Finish before sending or changing saved work when Web Locks are unavailable", async () => {
    const storage = memoryStorage();
    const session = startTwoProblemSession();
    const answer = createShortNumericAnswerState();
    expect(await createPracticeSessionSnapshot(session, answer, storage)).toBe(
      true,
    );
    const before = storage.getItem(PRACTICE_SESSION_STORAGE_KEY);
    vi.stubGlobal("navigator", {});
    const persist = vi.fn(async () => {});
    expect(
      await completeServerBackedPracticeSession(
        session,
        answer,
        [result(0, "no-valid-submissions")],
        storage,
        persist,
      ),
    ).toBe("blocked");
    expect(persist).not.toHaveBeenCalled();
    expect(storage.getItem(PRACTICE_SESSION_STORAGE_KEY)).toBe(before);
    expect(
      storage.getItem("olympiad-trainer:practice-server-finish-request"),
    ).toBeNull();
  });
  it.each([
    ["set", "olympiad-trainer:practice-server-finish-request"],
    ["set", "olympiad-trainer:practice-progress-finish-pending"],
    ["set", PRACTICE_LATEST_COMPLETED_STORAGE_KEY],
    ["remove", PRACTICE_SESSION_STORAGE_KEY],
    ["remove", "olympiad-trainer:practice-progress-finish-pending"],
    ["remove", "olympiad-trainer:practice-server-finish-request"],
  ] as const)(
    "recovers a current Finish after %s fails for %s",
    async (operation, failingKey) => {
      const storage = memoryStorage();
      const session = {
        sessionId: crypto.randomUUID(),
        activeProblemIndex: 2 as const,
        completedResults: [
          result(0, "no-valid-submissions", true),
          result(1, "no-valid-submissions", true),
        ],
      };
      const answer = createMultipleChoiceSetAnswerState();
      const results = [
        ...session.completedResults,
        result(2, "no-valid-submissions"),
      ];
      await seedActiveSnapshot(session, answer, storage);
      const before = storage.getItem(PRACTICE_SESSION_STORAGE_KEY);
      let fail = true;
      const failingStorage = {
        ...storage,
        setItem: (key: string, value: string) => {
          if (fail && operation === "set" && key === failingKey) {
            fail = false;
            throw Error("Local write unavailable");
          }
          storage.setItem(key, value);
        },
        removeItem: (key: string) => {
          if (fail && operation === "remove" && key === failingKey) {
            fail = false;
            throw Error("Local removal unavailable");
          }
          storage.removeItem(key);
        },
      };
      const persist = vi
        .fn<(payload: unknown) => Promise<void>>()
        .mockResolvedValue(undefined);
      expect(
        await completeServerBackedPracticeSession(
          session,
          answer,
          results,
          failingStorage,
          persist,
        ),
      ).toBe(
        operation === "set" &&
          failingKey === "olympiad-trainer:practice-server-finish-request"
          ? "blocked"
          : "reconciliation-pending",
      );
      expect(fail).toBe(false);
      const requestKey = "olympiad-trainer:practice-server-finish-request";
      const request = storage.getItem(requestKey);
      if (request !== null) {
        expect(
          await createPracticeSessionSnapshot(
            startTwoProblemSession(),
            createShortNumericAnswerState(),
            storage,
          ),
        ).toBe(false);
        expect(
          await savePracticeSessionSnapshot(session, answer, storage),
        ).toBe(false);
        expect(storage.getItem(requestKey)).toBe(request);
      }
      const restored = await readPracticeSessionSnapshot(storage);
      if (restored) {
        expect(storage.getItem(PRACTICE_SESSION_STORAGE_KEY)).toBe(before);
        expect(
          await completeServerBackedPracticeSession(
            session,
            answer,
            results,
            storage,
            persist,
          ),
        ).toBe("completed");
      }
      expect(readLatestCompletedResults(storage)).toEqual(results);
      expect(storage.getItem(PRACTICE_SESSION_STORAGE_KEY)).toBeNull();
      expect(storage.getItem(requestKey)).toBeNull();
      expect(
        storage.getItem("olympiad-trainer:practice-progress-finish-pending"),
      ).toBeNull();
      expect(persist).toHaveBeenCalled();
      for (const [payload] of persist.mock.calls)
        expect(payload).toEqual(persist.mock.calls[0][0]);
    },
  );

  it("latches after successful Finish before navigation can write or Pause", async () => {
    const storage = memoryStorage();
    const session = {
      sessionId: crypto.randomUUID(),
      activeProblemIndex: 2 as const,
      completedResults: [
        result(0, "eventually-correct"),
        result(1, "eventually-correct"),
      ],
    };
    const answer = createMultipleChoiceSetAnswerState();
    const results = [
      ...session.completedResults,
      result(2, "no-valid-submissions"),
    ];
    const completionLatch = { current: false };
    await seedActiveSnapshot(session, answer, storage);
    let navigations = 0;
    let navigationCheck: Promise<void> | null = null;

    expect(
      await finishPracticeSessionAndNavigate(
        completionLatch,
        session,
        answer,
        results,
        () => {
          navigations += 1;
          navigationCheck = (async () => {
            expect(completionLatch.current).toBe(true);
            expect(await readPracticeSessionSnapshot(storage)).toBeNull();
            expect(
              await savePracticeSessionWhileActive(
                completionLatch,
                session,
                answer,
                storage,
              ),
            ).toBe(false);
            const pause = async () => {
              if (
                !(await savePracticeSessionWhileActive(
                  completionLatch,
                  session,
                  answer,
                  storage,
                ))
              )
                return false;
              navigations += 1;
              return true;
            };
            expect(await pause()).toBe(false);
          })();
        },
        storage,
      ),
    ).toBe("completed");

    await navigationCheck;
    expect(navigations).toBe(1);
    expect(await readPracticeSessionSnapshot(storage)).toBeNull();
    expect(readLatestCompletedResults(storage)).toEqual(results);
  });

  it("does not latch a failed Finish and permits a successful retry", async () => {
    const storage = memoryStorage();
    const session = {
      sessionId: crypto.randomUUID(),
      activeProblemIndex: 2 as const,
      completedResults: [
        result(0, "eventually-correct"),
        result(1, "eventually-correct"),
      ],
    };
    const answer = {
      ...createMultipleChoiceSetAnswerState(),
      selectedOptionIds: ["sum-20"],
      status: "incorrect" as const,
      practice: recordAnswerResult(startPractice(), {
        status: "incorrect",
        normalizedAnswer: '["sum-20"]',
      }),
    };
    const results = [...session.completedResults, result(2, "incorrect-only")];
    const completionLatch = { current: false };
    let navigations = 0;
    await seedActiveSnapshot(session, answer, storage);
    const failedWrite = {
      ...storage,
      setItem: (key: string, value: string) => {
        if (key === PRACTICE_LATEST_COMPLETED_STORAGE_KEY)
          throw new Error("QuotaExceededError");
        storage.setItem(key, value);
      },
    };

    expect(
      await finishPracticeSessionAndNavigate(
        completionLatch,
        session,
        answer,
        results,
        () => {
          navigations += 1;
        },
        failedWrite,
      ),
    ).toBe("reconciliation-pending");
    expect(completionLatch.current).toBe(false);
    expect(navigations).toBe(0);
    expect(await readPracticeSessionSnapshot(storage)).not.toBeNull();
    expect(
      await savePracticeSessionWhileActive(
        completionLatch,
        session,
        answer,
        storage,
      ),
    ).toBe(false);
    expect(
      await finishPracticeSessionAndNavigate(
        completionLatch,
        session,
        answer,
        results,
        () => {
          navigations += 1;
        },
        storage,
      ),
    ).toBe("completed");
    expect(navigations).toBe(1);
  });

  it("finishes into a separate factual snapshot and survives another read", async () => {
    const storage = memoryStorage();
    const session = startTwoProblemSession();
    const answer = createShortNumericAnswerState();
    const results = [result(0, "no-valid-submissions")];
    await seedActiveSnapshot(session, answer, storage);

    expect(
      await completePracticeSession(session, answer, results, storage),
    ).toBe(true);
    expect(await readPracticeSessionSnapshot(storage)).toBeNull();
    expect(readLatestCompletedResults(storage)).toEqual(results);
    expect(
      JSON.parse(storage.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY)!),
    ).toEqual(results);
    expect(
      storage.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY),
    ).not.toContain("answer");
    expect(
      storage.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY),
    ).not.toContain("text");
    expect(
      storage.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY),
    ).not.toContain("assessment");
  });

  it("preserves Skip and mixed ordered results, then replaces the latest completion", async () => {
    const storage = memoryStorage();
    const skipped = result(0, "incorrect-only", true);
    const session = advanceTwoProblemSession(
      startTwoProblemSession(),
      skipped,
    )!;
    const answer = {
      rawAnswer: "17",
      status: "correct" as const,
      practice: recordAnswerResult(startPractice(), {
        status: "correct",
        normalizedAnswer: "17",
      }),
    };
    const mixed = [skipped, result(1, "eventually-correct")];
    await seedActiveSnapshot(session, answer, storage);

    expect(await completePracticeSession(session, answer, mixed, storage)).toBe(
      true,
    );
    expect(readLatestCompletedResults(storage)).toEqual(mixed);

    const newSession = startTwoProblemSession();
    const newAnswer = {
      rawAnswer: "17",
      status: "incorrect" as const,
      practice: recordAnswerResult(startPractice(), {
        status: "incorrect",
        normalizedAnswer: "17",
      }),
    };
    await seedActiveSnapshot(newSession, newAnswer, storage);
    expect(await readPracticeSessionSnapshot(storage)).not.toBeNull();
    expect(readLatestCompletedResults(storage)).toEqual(mixed);

    const replacement = [result(0, "incorrect-only")];
    expect(
      await completePracticeSession(
        newSession,
        newAnswer,
        replacement,
        storage,
      ),
    ).toBe(true);
    expect(await readPracticeSessionSnapshot(storage)).toBeNull();
    expect(readLatestCompletedResults(storage)).toEqual(replacement);
  });

  it("accepts an unfinished final result without loosening navigation results", async () => {
    expect(
      validateLatestCompletedResults([result(0, "no-valid-submissions")]),
    ).not.toBeNull();
    expect(
      validateLatestCompletedResults([result(0, "incorrect-only")]),
    ).not.toBeNull();
    expect(
      validateLatestCompletedResults([
        result(0, "eventually-correct"),
        result(1, "incorrect-only"),
      ]),
    ).not.toBeNull();
    expect(
      validateLatestCompletedResults([
        result(0, "incorrect-only"),
        result(1, "eventually-correct"),
      ]),
    ).toBeNull();
    expect(
      validateLatestCompletedResults([result(0, "incorrect-only", true)]),
    ).toBeNull();
    expect(
      validateLatestCompletedResults([
        result(0, "eventually-correct"),
        result(1, "incorrect-only", true),
        result(2, "no-valid-submissions", true),
      ]),
    ).not.toBeNull();
  });

  it("fails closed for malformed, stale, protected, and impossible completed data", async () => {
    const good = result(0, "eventually-correct");
    const invalid = [
      [],
      [good, good],
      [{ ...good, problemId: "unknown" }],
      [{ ...good, problemTitle: "Wrong" }],
      [{ ...good, rawAnswer: "17" }],
      [{ ...good, summary: { ...good.summary, validSubmissionCount: -1 } }],
      [
        {
          ...good,
          summary: {
            ...good.summary,
            outcome: "incorrect-only",
            validSubmissionCount: 0,
          },
        },
      ],
      [
        {
          ...good,
          summary: {
            ...good.summary,
            hintExposures: [
              {
                hintId: "unknown",
                level: "focus",
                validSubmissionCountAtOpen: 0,
              },
            ],
          },
        },
      ],
      [
        {
          ...good,
          summary: {
            ...good.summary,
            solutionExposure: {
              solutionId: "coinciding-seats-full-solution",
              validSubmissionCountAtOpen: 0,
            },
          },
        },
      ],
      [{ ...good, taskOutcome: "skipped" }],
      [result(1, "eventually-correct")],
    ];
    for (const value of invalid) {
      expect(validateLatestCompletedResults(value)).toBeNull();
    }

    const storage = memoryStorage();
    storage.setItem(
      PRACTICE_LATEST_COMPLETED_STORAGE_KEY,
      JSON.stringify(invalid[0]),
    );
    expect(readLatestCompletedResults(storage)).toBeNull();
    expect(storage.getItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY)).toBe(
      JSON.stringify(invalid[0]),
    );
    expect(readLatestCompletedResults(storage)).toBeNull();
  });

  it("does not let a malformed completed read erase a newer completion", () => {
    const storage = memoryStorage();
    const malformed = "{malformed";
    const replacement = [result(0, "eventually-correct")];
    storage.setItem(PRACTICE_LATEST_COMPLETED_STORAGE_KEY, malformed);
    let observedOldValue = false;
    const racingStorage = {
      ...storage,
      getItem: (key: string) => {
        const value = storage.getItem(key);
        if (key === PRACTICE_LATEST_COMPLETED_STORAGE_KEY) {
          observedOldValue = true;
          expect(value).toBe(malformed);
          expect(saveLatestCompletedResults(replacement, storage)).toBe(true);
        }
        return value;
      },
      removeItem: vi.fn(storage.removeItem),
      setItem: vi.fn(storage.setItem),
    } as Storage;

    expect(readLatestCompletedResults(racingStorage)).toBeNull();
    expect(observedOldValue).toBe(true);
    expect(racingStorage.removeItem).not.toHaveBeenCalled();
    expect(racingStorage.setItem).not.toHaveBeenCalled();
    expect(readLatestCompletedResults(storage)).toEqual(replacement);
  });

  it("does not let stale completed verification erase a newer completion", async () => {
    const storage = memoryStorage();
    const replacement = [result(0, "eventually-correct")];
    const invalid = [
      replacement[0],
      {
        ...result(1, "eventually-correct"),
        reasoningCheckpointObservation: {
          checkpointId: SOCK_REASONING_CHECKPOINT_ID,
          selectedOptionId: "B",
          outcome: "correct",
          validSubmissionCountAtSubmit: 1,
        },
        firstCorrectSubmissionCount: 1,
      },
    ];
    expect(validateLatestCompletedResults(invalid)).not.toBeNull();
    storage.setItem(
      PRACTICE_LATEST_COMPLETED_STORAGE_KEY,
      JSON.stringify(invalid),
    );
    const remove = vi.spyOn(storage, "removeItem");
    const write = vi.spyOn(storage, "setItem");
    let resolveVerification!: (value: { valid: false }) => void;
    const pending = readVerifiedLatestCompletedResults(
      () =>
        new Promise<{ valid: false }>((resolve) => {
          resolveVerification = resolve;
        }),
      storage,
    );

    expect(saveLatestCompletedResults(replacement, storage)).toBe(true);
    const writesAfterReplacement = write.mock.calls.length;
    resolveVerification({ valid: false });
    await expect(pending).rejects.toThrow("changed during verification");
    expect(remove).not.toHaveBeenCalled();
    expect(write).toHaveBeenCalledTimes(writesAfterReplacement);
    expect(readLatestCompletedResults(storage)).toEqual(replacement);
  });

  it("keeps the old completion and Practice retryable when clear or completed write fails", async () => {
    const storage = memoryStorage();
    const oldResults = [result(0, "eventually-correct")];
    const newResults = [result(0, "incorrect-only")];
    const session = startTwoProblemSession();
    const answer = {
      rawAnswer: "17",
      status: "incorrect" as const,
      practice: recordAnswerResult(startPractice(), {
        status: "incorrect",
        normalizedAnswer: "17",
      }),
    };
    saveLatestCompletedResults(oldResults, storage);
    await seedActiveSnapshot(session, answer, storage);

    const failedClear = {
      ...storage,
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(
      await completePracticeSession(session, answer, newResults, failedClear),
    ).toBe(false);
    expect(await readPracticeSessionSnapshot(storage)).not.toBeNull();
    expect(readLatestCompletedResults(storage)).toEqual(oldResults);

    const failedCompletedWrite = {
      ...storage,
      setItem: (key: string, value: string) => {
        if (key === PRACTICE_LATEST_COMPLETED_STORAGE_KEY)
          throw new Error("QuotaExceededError");
        storage.setItem(key, value);
      },
    };
    expect(
      await completePracticeSession(
        session,
        answer,
        newResults,
        failedCompletedWrite,
      ),
    ).toBe(false);
    expect(await readPracticeSessionSnapshot(storage)).not.toBeNull();
    expect(readLatestCompletedResults(storage)).toEqual(oldResults);
    expect(
      await completePracticeSession(session, answer, newResults, storage),
    ).toBe(true);
    expect(await readPracticeSessionSnapshot(storage)).toBeNull();
    expect(readLatestCompletedResults(storage)).toEqual(newResults);
    expect(storage.getItem(PRACTICE_SESSION_STORAGE_KEY)).toBeNull();
  });

  it("finishes no-next explicitly, preserving the prior completion through failed transitions", async () => {
    const storage = memoryStorage();
    const previous = [result(0, "eventually-correct")];
    const session: NoNextTwoProblemSessionState = {
      sessionId: crypto.randomUUID(),
      status: "no-next",
      completedResults: [
        result(0, "eventually-correct"),
        result(1, "incorrect-only", true),
        result(2, "no-valid-submissions", true),
      ],
    };
    const completionLatch = { current: false };
    const navigate = vi.fn();
    expect(saveLatestCompletedResults(previous, storage)).toBe(true);
    await seedNoNextSnapshot(session, storage);
    const originalNoNext = storage.getItem(PRACTICE_SESSION_STORAGE_KEY);

    const failedClear = {
      ...storage,
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(
      await finishPracticeSessionAndNavigate(
        completionLatch,
        session,
        null,
        session.completedResults,
        navigate,
        failedClear,
      ),
    ).toBe("reconciliation-pending");
    expect(storage.getItem(PRACTICE_SESSION_STORAGE_KEY)).toBe(originalNoNext);
    expect(readLatestCompletedResults(storage)).toEqual(previous);

    const failedCompletedWrite = {
      ...storage,
      setItem: (key: string, value: string) => {
        if (key === PRACTICE_LATEST_COMPLETED_STORAGE_KEY)
          throw new Error("QuotaExceededError");
        storage.setItem(key, value);
      },
    };
    expect(
      await finishPracticeSessionAndNavigate(
        completionLatch,
        session,
        null,
        session.completedResults,
        navigate,
        failedCompletedWrite,
      ),
    ).toBe("reconciliation-pending");
    expect(completionLatch.current).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    expect(storage.getItem(PRACTICE_SESSION_STORAGE_KEY)).toBe(originalNoNext);
    expect(readLatestCompletedResults(storage)).toEqual(previous);

    expect(
      await finishPracticeSessionAndNavigate(
        completionLatch,
        session,
        null,
        session.completedResults,
        navigate,
        storage,
      ),
    ).toBe("completed");
    expect(completionLatch.current).toBe(true);
    expect(navigate).toHaveBeenCalledOnce();
    expect(await readPracticeSessionSnapshot(storage)).toBeNull();
    expect(readLatestCompletedResults(storage)).toEqual(
      session.completedResults,
    );
  });

  it("keeps no-next unfinished when the server Finish request cannot be written", async () => {
    const storage = memoryStorage();
    const previous = [result(0, "eventually-correct")];
    const session: NoNextTwoProblemSessionState = {
      sessionId: crypto.randomUUID(),
      status: "no-next",
      completedResults: [
        result(0, "eventually-correct"),
        result(1, "no-valid-submissions", true),
        result(2, "no-valid-submissions", true),
      ],
    };
    const latch = { current: false };
    const navigate = vi.fn();
    saveLatestCompletedResults(previous, storage);
    await seedNoNextSnapshot(session, storage);
    const failedWrites = {
      ...storage,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };

    expect(
      await finishPracticeSessionAndNavigate(
        latch,
        session,
        null,
        session.completedResults,
        navigate,
        failedWrites,
      ),
    ).toBe("blocked");
    expect(latch.current).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    expect(readLatestCompletedResults(storage)).toEqual(previous);
    expect(await readPracticeSessionSnapshot(storage)).toEqual(session);

    expect(
      await finishPracticeSessionAndNavigate(
        latch,
        session,
        null,
        session.completedResults,
        navigate,
        storage,
      ),
    ).toBe("completed");
    expect(navigate).toHaveBeenCalledOnce();
    expect(readLatestCompletedResults(storage)).toEqual(
      session.completedResults,
    );
    expect(latch.current).toBe(true);
  });
});

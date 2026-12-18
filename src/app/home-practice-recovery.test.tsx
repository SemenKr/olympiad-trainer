import { installImmediatePracticeSessionLock } from "../modules/practice/ui/practice-session-lock.test-helper";
// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./practice/actions", () => ({
  verifyPersistedReasoningCheckpointObservation: vi.fn(),
}));
vi.mock("./progress/actions", () => ({
  readServerAdaptiveRecommendation: vi.fn(),
  readServerReviewAvailability: vi.fn(),
  readServerLearningPath: vi.fn(),
  readServerPracticeJourney: vi.fn(async () => 0),
}));
vi.mock("../modules/practice/ui/server-progress-import", () => ({
  ensureServerProgressImported: vi.fn(),
}));
vi.mock("../modules/practice/ui/practice-session-storage", () => ({
  getStoredProblemTitle: () => "Совпадающие места",
  readVerifiedLatestCompletedResults: vi.fn(),
  readVerifiedPracticeSessionSnapshot: vi.fn(),
}));

import {
  HomeCurrentPracticeLink,
  HomePracticeAction,
  HomePracticeProgress,
} from "./home-practice-action";
import {
  readServerAdaptiveRecommendation,
  readServerPracticeJourney,
} from "./progress/actions";
import { ensureServerProgressImported } from "../modules/practice/ui/server-progress-import";
import {
  readVerifiedLatestCompletedResults,
  readVerifiedPracticeSessionSnapshot,
} from "../modules/practice/ui/practice-session-storage";
import { LearnerViewReady } from "./identity/learner-view-readiness";
import { startPractice } from "../modules/practice/application/practice-state";

const unfinished = {
  sessionId: "00000000-0000-4000-8000-000000000065",
  problemIds: [
    "coinciding-seats",
    "guaranteed-sock-pair",
    "table-impossible-sums",
  ] as const,
  activeProblemIndex: 0 as const,
  completedResults: [],
  activePractice: startPractice(),
  rawAnswer: "draft",
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.mocked(readVerifiedPracticeSessionSnapshot).mockResolvedValue({
    value: unfinished,
    interpretation: null,
  });
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

beforeEach(installImmediatePracticeSessionLock);

it("clears the previous learner's Home Journey while the next learner's XP loads", async () => {
  let resolveNext!: (totalXp: number) => void;
  vi.mocked(readServerPracticeJourney)
    .mockResolvedValueOnce(70)
    .mockImplementationOnce(
      () => new Promise((resolve) => (resolveNext = resolve)),
    );
  const container = document.createElement("div");
  const root = createRoot(container);

  try {
    await act(async () =>
      root.render(<HomePracticeProgress subject="russian" enabled />),
    );
    expect(container.textContent).toContain("70 XP");
    await act(async () =>
      root.render(<HomePracticeProgress subject="russian" enabled={false} />),
    );
    await act(async () =>
      root.render(<HomePracticeProgress subject="russian" enabled />),
    );
    expect(container.textContent).not.toContain("70 XP");
    await act(async () => resolveNext(20));
    expect(container.textContent).toContain("20 XP");
  } finally {
    await act(async () => root.unmount());
  }
});

it("shows only a verified current position and clears it on refresh or identity change", async () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  const render = (enabled: boolean) =>
    root.render(
      <LearnerViewReady value={enabled}>
        <HomeCurrentPracticeLink />
      </LearnerViewReady>,
    );

  try {
    await act(async () => render(false));
    expect(readVerifiedPracticeSessionSnapshot).not.toHaveBeenCalled();
    expect(container.textContent).toBe("Открыть тренировку");

    await act(async () => render(true));
    expect(container.textContent).toContain("Математика · задача 1 из 3");
    expect(container.querySelector("a")?.getAttribute("href")).toBe(
      "/practice",
    );

    vi.mocked(readVerifiedPracticeSessionSnapshot).mockRejectedValueOnce(
      new Error("Stale draft"),
    );
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(container.textContent).toBe("Открыть тренировку");

    await act(async () => window.dispatchEvent(new Event("pageshow")));
    expect(container.textContent).toContain("Математика · задача 1 из 3");
    await act(async () => render(false));
    expect(container.textContent).toBe("Открыть тренировку");
  } finally {
    await act(async () => root.unmount());
  }
});

it("offers a practice link before the personalized action is ready", () => {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(<HomePracticeAction />);
  const action = container.querySelector('[class*="next-action"]')!;
  expect(action.querySelector('a[href="/practice"]')?.textContent).toContain(
    "Открыть тренировку",
  );
});

it.each(["next action", "unrelated link", "body"])(
  "resolves delayed personalization with focus on %s",
  async (focus) => {
    let resolve!: (
      value: Awaited<ReturnType<typeof readVerifiedPracticeSessionSnapshot>>,
    ) => void;
    vi.mocked(readVerifiedPracticeSessionSnapshot).mockImplementationOnce(
      () => new Promise((done) => (resolve = done)),
    );
    vi.mocked(readVerifiedLatestCompletedResults).mockResolvedValue({
      value: null,
      interpretation: null,
    });
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    try {
      await act(async () =>
        root.render(<HomePracticeAction enabled={false} />),
      );
      expect(readVerifiedPracticeSessionSnapshot).not.toHaveBeenCalled();
      const choose = container.querySelector<HTMLAnchorElement>(
        'a[href="/practice/choose"]',
      )!;
      const provisional = container.querySelector<HTMLAnchorElement>(
        '[class*="next-action"] a[href="/practice"]',
      )!;
      const before =
        focus === "next action"
          ? provisional
          : focus === "unrelated link"
            ? choose
            : document.body;
      before.focus();
      await act(async () => root.render(<HomePracticeAction enabled />));
      expect(document.activeElement).toBe(before);
      await act(async () =>
        resolve({ value: unfinished, interpretation: null }),
      );
      expect(container.textContent).toContain("Продолжить тренировку");
      const resume = container.querySelector(
        '[class*="next-action"] a[href="/practice"]',
      );
      expect(resume).not.toBe(provisional);
      expect(document.activeElement).toBe(
        focus === "next action" ? resume : before,
      );
    } finally {
      await act(async () => root.unmount());
    }
  },
);

it("replaces loading content with verified Resume without changing the surrounding action card", async () => {
  let resolve!: (
    value: Awaited<ReturnType<typeof readVerifiedPracticeSessionSnapshot>>,
  ) => void;
  vi.mocked(readVerifiedPracticeSessionSnapshot).mockImplementationOnce(
    () => new Promise((done) => (resolve = done)),
  );
  vi.mocked(readVerifiedLatestCompletedResults).mockResolvedValue({
    value: null,
    interpretation: null,
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<HomePracticeAction />));
    const action = container.querySelector('[class*="next-action"]')!;
    expect(action.querySelector('a[href="/practice"]')).not.toBeNull();
    await act(async () => resolve({ value: unfinished, interpretation: null }));
    const loadedAction = container.querySelector('[class*="next-action"]')!;
    expect(loadedAction.className).toBe(action.className);
    expect(loadedAction.querySelector('[role="status"]')).toBeNull();
    expect(
      loadedAction.querySelector('a[href="/practice"]')?.textContent,
    ).toContain("Продолжить тренировку");
  } finally {
    await act(async () => root.unmount());
  }
});

it("restores the same loading footprint during a failed verification retry", async () => {
  let resolve!: (
    value: Awaited<ReturnType<typeof readVerifiedPracticeSessionSnapshot>>,
  ) => void;
  vi.mocked(readVerifiedPracticeSessionSnapshot)
    .mockRejectedValueOnce(Error("unavailable"))
    .mockImplementationOnce(() => new Promise((done) => (resolve = done)));
  vi.mocked(readVerifiedLatestCompletedResults).mockResolvedValue({
    value: null,
    interpretation: null,
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<HomePracticeAction />));
    const action = container.querySelector('[class*="next-action"]')!;
    expect(action.querySelector('[role="alert"]')?.textContent).toContain(
      "Не удалось проверить сохранённую тренировку",
    );
    await act(async () =>
      action.querySelector<HTMLButtonElement>("button")!.click(),
    );
    const retryAction = container.querySelector('[class*="next-action"]')!;
    expect(retryAction.className).toBe(action.className);
    expect(retryAction.querySelector('a[href="/practice"]')).not.toBeNull();
    await act(async () => resolve({ value: unfinished, interpretation: null }));
    expect(container.textContent).toContain("Продолжить тренировку");
  } finally {
    await act(async () => root.unmount());
  }
});

it("explains future saved work on Home without importing progress or starting another path", async () => {
  vi.mocked(readVerifiedPracticeSessionSnapshot).mockRejectedValueOnce(
    Object.assign(new Error("future Pack"), {
      name: "UnsupportedPracticeStateError",
    }),
  );
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<HomePracticeAction />));
    expect(container.textContent).toContain("Тренировка из более новой версии");
    expect(container.textContent).toContain("Данные сохранены");
    expect(container.textContent).toContain("Вернись к более новой версии");
    expect(ensureServerProgressImported).not.toHaveBeenCalled();
    expect(readServerAdaptiveRecommendation).not.toHaveBeenCalled();
    expect(readVerifiedLatestCompletedResults).not.toHaveBeenCalled();
    expect(container.querySelector('a[href="/practice"]')).toBeNull();
  } finally {
    await act(async () => root.unmount());
  }
});

it("keeps Resume usable while the secondary latest Summary verification is pending", async () => {
  let resolve!: (
    value: Awaited<ReturnType<typeof readVerifiedLatestCompletedResults>>,
  ) => void;
  vi.mocked(readVerifiedLatestCompletedResults).mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<HomePracticeAction />));
    expect(container.textContent).toContain("Продолжить тренировку");
    expect(container.querySelector('a[href="/practice"]')).not.toBeNull();
    expect(readServerAdaptiveRecommendation).not.toHaveBeenCalled();
    expect(ensureServerProgressImported).not.toHaveBeenCalled();
    await act(async () => resolve({ value: null, interpretation: null }));
    expect(container.textContent).toContain("Продолжить тренировку");
  } finally {
    await act(async () => root.unmount());
  }
});

it("reports a secondary Summary failure without hiding Resume, then retries", async () => {
  vi.mocked(readVerifiedLatestCompletedResults)
    .mockRejectedValueOnce(Error("verification unavailable"))
    .mockResolvedValue({ value: null, interpretation: null });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<HomePracticeAction />));
    expect(container.textContent).toContain("Продолжить тренировку");
    expect(container.textContent).toContain(
      "Не удалось проверить сохранённые итоги.",
    );
    expect(container.textContent).not.toContain("Начать тренировку");
    await act(async () =>
      container.querySelector<HTMLButtonElement>("button")!.click(),
    );
    expect(container.textContent).toContain("Продолжить тренировку");
    expect(container.textContent).not.toContain(
      "Не удалось проверить сохранённые итоги.",
    );
    expect(ensureServerProgressImported).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
  }
});

it("fails closed when unfinished verification fails instead of offering a new session", async () => {
  vi.mocked(readVerifiedPracticeSessionSnapshot).mockRejectedValueOnce(
    Error("storage unavailable"),
  );
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  try {
    await act(async () => root.render(<HomePracticeAction />));
    expect(container.textContent).toContain(
      "Не удалось проверить сохранённую тренировку.",
    );
    expect(container.textContent).not.toContain("Начать тренировку");
    expect(readServerAdaptiveRecommendation).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
  }
});

it.each(["success", "failure"])(
  "retains verified Resume throughout a deferred secondary Summary retry (%s)",
  async (outcome) => {
    let resolve!: (
      value: Awaited<ReturnType<typeof readVerifiedLatestCompletedResults>>,
    ) => void;
    let reject!: (error: Error) => void;
    vi.mocked(readVerifiedLatestCompletedResults)
      .mockRejectedValueOnce(Error("Summary unavailable"))
      .mockImplementationOnce(
        () =>
          new Promise((done, fail) => {
            resolve = done;
            reject = fail;
          }),
      );
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    try {
      await act(async () => root.render(<HomePracticeAction />));
      vi.mocked(readVerifiedPracticeSessionSnapshot).mockRejectedValue(
        Error("Unfinished verification unavailable now"),
      );
      await act(async () =>
        container.querySelector<HTMLButtonElement>("button")!.click(),
      );
      expect(container.textContent).toContain("Продолжить тренировку");
      expect(
        container.querySelector<HTMLButtonElement>("button")!.disabled,
      ).toBe(true);
      expect(readVerifiedPracticeSessionSnapshot).toHaveBeenCalledOnce();
      await act(async () => {
        if (outcome === "success")
          resolve({ value: null, interpretation: null });
        else reject(Error("Summary still unavailable"));
      });
      expect(container.textContent).toContain("Продолжить тренировку");
      expect(readVerifiedPracticeSessionSnapshot).toHaveBeenCalledOnce();
      expect(container.textContent).not.toContain(
        "Не удалось проверить сохранённую тренировку.",
      );
      if (outcome === "failure")
        expect(container.textContent).toContain(
          "Не удалось проверить сохранённые итоги.",
        );
      else
        expect(container.textContent).not.toContain(
          "Не удалось проверить сохранённые итоги.",
        );
    } finally {
      await act(async () => root.unmount());
    }
  },
);

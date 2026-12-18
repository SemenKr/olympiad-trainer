import { installImmediatePracticeSessionLock } from "./practice-session-lock.test-helper";
// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../app/practice/actions", () => ({
  verifyPersistedReasoningCheckpointObservation: vi.fn(),
}));
vi.mock("../../../app/progress/actions", () => ({
  readServerAdaptiveRecommendation: vi.fn(async () => ({
    availability: { status: "none" },
    hasPracticeHistory: true,
  })),
  readServerProgress: vi.fn(),
  readServerRecentPracticeEpisodes: vi.fn(async () => []),
  readServerPracticeJourney: vi.fn(async () => 70),
  readServerLearningPath: vi.fn(async () => []),
  readServerReviewAvailability: vi.fn(),
}));
vi.mock("./server-progress-import", () => ({
  ensureServerProgressImported: vi.fn(async () => {}),
}));

import {
  readServerProgress,
  readServerRecentPracticeEpisodes,
  readServerReviewAvailability,
  readServerLearningPath,
} from "../../../app/progress/actions";
import { ProgressOverview } from "./progress-overview";
import { SessionSummary } from "./session-summary";

beforeEach(installImmediatePracticeSessionLock);

describe("Summary and Progress hierarchy", () => {
  it("keeps episode outcomes and checkpoint evidence outside Journey/actions", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToStaticMarkup(
      <SessionSummary
        results={[
          {
            problemId: "guaranteed-sock-pair",
            problemTitle: "Носки в пакете",
            summary: {
              outcome: "eventually-correct",
              validSubmissionCount: 1,
              hintExposures: [],
              solutionExposure: null,
            },
          },
        ]}
        journeyFinish={{
          earnedXp: 20,
          totalXp: 70,
          newlyReachedMilestone: "50 XP практики",
        }}
      />,
    );
    const sidebar = container.querySelector("aside")!;
    const journey = container.querySelector(
      '[aria-labelledby="summary-journey-title"]',
    )!;
    expect(journey.textContent).toContain("+20 XP");
    expect(journey.textContent).toContain("За эту тренировку");
    expect(journey.textContent).toContain("Всего 70 XP");
    expect(journey.textContent).toContain("Уровень пути 2 · В движении");
    expect(journey.textContent).not.toContain("50 XP практики");
    expect(journey.textContent).toContain(
      "XP показывает участие, а не уровень знаний.",
    );
    expect(journey.textContent).toContain(
      "Уровень пути и медали тоже показывают участие.",
    );
    for (const section of [journey, sidebar]) {
      expect(section.textContent).not.toContain("Решено самостоятельно");
      expect(section.textContent).not.toContain("Как гарантировать результат");
    }
    const title = container.querySelector("h3")!;
    expect(title.textContent).toBe("Носки в пакете");
    expect(title.nextElementSibling?.textContent).toBe("Решено самостоятельно");
    expect(container.textContent).toContain("не оценка твоих способностей");
    expect(
      [...sidebar.querySelectorAll("a")].map((link) =>
        link.getAttribute("href"),
      ),
    ).toEqual(["/5/mathematics", "/5/mathematics/progress", "/"]);
  });

  it.each(
    [true, false, null].flatMap((available) =>
      [0, 1, 3].map((episodeCount) => ({ available, episodeCount })),
    ),
  )(
    "keeps independent content groups with Review $available and $episodeCount recent episodes",
    async ({ available, episodeCount }) => {
      vi.mocked(readServerRecentPracticeEpisodes).mockResolvedValue(
        Array.from({ length: episodeCount }, (_, index) => ({
          mode: "core" as const,
          completedAt: new Date(Date.UTC(2026, 9, 9 - index)).toISOString(),
          problems: [],
        })),
      );
      vi.mocked(readServerProgress).mockResolvedValue([
        {
          learnerLabel: "Навык переноса",
          progressGroup: "Получается в разных задачах",
          conclusion: "Существующий вывод о переносе",
        },
        {
          learnerLabel: "Навык узнавания",
          progressGroup: "Начинаю разбираться",
          conclusion: "Существующий ограниченный вывод",
        },
        {
          learnerLabel: "Новая идея",
          progressGroup: null,
          conclusion: "Пока рано сказать",
        },
      ]);
      vi.mocked(readServerLearningPath).mockRejectedValueOnce(
        new Error("Path unavailable"),
      );
      if (available === null) {
        vi.mocked(readServerReviewAvailability).mockRejectedValueOnce(
          new Error("Review unavailable"),
        );
      } else {
        vi.mocked(readServerReviewAvailability).mockResolvedValue(available);
      }
      const container = document.createElement("div");
      document.body.append(container);
      const root = createRoot(container);
      try {
        await act(async () => root.render(<ProgressOverview />));
        const evidence = container.querySelector(
          '[aria-labelledby="evidence-heading"]',
        )!;
        expect(evidence.querySelectorAll("h3")).toHaveLength(3);
        const work = evidence.parentElement!;
        const support = work.nextElementSibling!;
        expect(work.className).toContain("work");
        expect(support.className).toContain("support");
        expect(work.children).toHaveLength(2);
        const recent = work.lastElementChild!;
        expect(recent.querySelectorAll("ol > li")).toHaveLength(episodeCount);
        expect(recent.textContent?.includes("Недавняя работа")).toBe(
          episodeCount > 0,
        );
        expect(
          Array.from(support.children, (child) => child.className),
        ).toEqual([
          expect.stringContaining("next"),
          expect.stringContaining("path"),
          expect.stringContaining("journey"),
          expect.stringContaining("destinations"),
        ]);
        expect(work.querySelector("a, button, [tabindex]")).toBeNull();
        expect(support.querySelector("[tabindex]")).toBeNull();
        expect(document.activeElement).toBe(container.querySelector("h1"));
        expect(evidence.textContent).toContain("Начинаю разбираться");
        expect(evidence.textContent).toContain("Получается в разных задачах");
        expect(evidence.textContent).toContain("Пока рано сказать");
        expect(evidence.textContent).not.toContain("XP");
        expect(
          container.querySelector(
            'section[class*="destinations"] a[href="/practice/choose"]',
          )?.textContent,
        ).toBe("Выбрать тренировку");
        expect(container.querySelector('a[href="/"]')).not.toBeNull();
        expect(container.textContent).toContain("70 XP");
        expect(container.textContent).toContain(
          "XP отмечает практику, а не уровень знаний.",
        );
        expect(
          container.querySelector('a[href="/practice/review"]') !== null,
        ).toBe(available === true);
        const review = container.querySelector(
          '[aria-label="Повторная попытка"]',
        );
        if (available !== false) {
          expect(review).not.toBeNull();
          expect(evidence.contains(review)).toBe(false);
          expect(
            evidence.compareDocumentPosition(review!) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ).toBeTruthy();
        } else {
          expect(review).toBeNull();
        }
        if (available === null)
          expect(
            review?.querySelector('[role="alert"]')?.textContent,
          ).toContain("Не удалось проверить");
      } finally {
        await act(async () => root.unmount());
        container.remove();
      }
    },
  );
});

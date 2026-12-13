// @vitest-environment jsdom
import { installImmediatePracticeSessionLock } from "../../../modules/practice/ui/practice-session-lock.test-helper";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import {
  packById,
  packHref,
  PRACTICE_PACKS,
  type PackId,
} from "../../../modules/practice/application/completed-practice-episode";
import { LEARNING_PATH_V1 } from "../../../modules/practice/application/learning-path";
import { MATH_BATCH_A_PACKS } from "../../../modules/practice/application/math-batch-a-packs";
const readiness = vi.hoisted(() => ({ ready: true }));
const admission = vi.hoisted(() => ({ mathBatchA: false }));
vi.mock("../../../modules/practice/server/math-batch-a-admission", () => ({
  mathBatchARehearsalEnabled: () => admission.mathBatchA,
}));
vi.mock("../../identity/learner-view-readiness", () => ({
  useLearnerViewReady: () => readiness.ready,
}));
vi.mock("../actions", () => ({
  verifyPersistedReasoningCheckpointObservation: vi.fn(),
}));
vi.mock("../../../modules/practice/ui/practice-session-storage", () => ({
  readVerifiedPracticeSessionSnapshot: vi.fn(async () => ({ value: null })),
}));
vi.mock("../../../modules/practice/ui/server-progress-import", () => ({
  ensureServerProgressImported: vi.fn(async () => {}),
}));
vi.mock("../../progress/actions", () => ({ readServerLearningPath: vi.fn() }));

import { readServerLearningPath } from "../../progress/actions";
import { readVerifiedPracticeSessionSnapshot } from "../../../modules/practice/ui/practice-session-storage";
import ChoosePracticePage from "./page";

beforeEach(async () => {
  readiness.ready = true;
  admission.mathBatchA = false;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  await installImmediatePracticeSessionLock();
  vi.mocked(readVerifiedPracticeSessionSnapshot).mockResolvedValue({
    value: null,
    interpretation: null,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  document.body.replaceChildren();
});

function catalog(container: HTMLElement) {
  expect(
    [...container.querySelectorAll('a[href="/practice"]')].some(
      (link) => link.textContent === "Обычная тренировка",
    ),
  ).toBe(true);
  const cards = [...container.querySelectorAll("article")];
  expect(cards).toHaveLength(32);
  const additional = PRACTICE_PACKS.filter(
    ({ id }) => !LEARNING_PATH_V1.some(({ packId }) => packId === id),
  );
  const expected = [
    ...LEARNING_PATH_V1.map(({ packId }) => packById(packId)!),
    ...additional,
  ];
  const nav = container.querySelector('nav[aria-label="Разделы каталога"]')!;
  for (const [index, [id, count, tag]] of (
    [
      ["recommended-packs", 18, "ol"],
      ["additional-packs", 14, "ul"],
    ] as const
  ).entries()) {
    const section = container.querySelector(
      `section[aria-labelledby="${id}"]`,
    )!;
    const heading = section.querySelector("h2")!;
    const link = nav.querySelectorAll("a")[index];
    expect(link.getAttribute("href")).toBe(`#${id}`);
    expect(link.textContent).toBe(heading.textContent);
    expect(heading.tabIndex).toBe(-1);
    expect(section.querySelectorAll(`${tag} > li`)).toHaveLength(count);
  }
  expect(cards.map((card) => card.getAttribute("aria-labelledby"))).toEqual(
    expected.map(({ id }) => `${id}-title`),
  );
  for (const [index, pack] of expected.entries()) {
    const card = cards[index];
    const link = card.querySelector("a")!;
    expect(link.getAttribute("href")).toBe(packHref(pack.id));
    expect(link.getAttribute("aria-label")).toBe(`Начать набор «${pack.name}»`);
    expect(card.querySelector("h3")?.textContent).toBe(pack.name);
    expect(card.textContent).toContain(`${pack.problemIds.length} задачи`);
    expect(link.hasAttribute("aria-disabled")).toBe(false);
    if (index < LEARNING_PATH_V1.length) {
      expect(card.textContent).toContain(`Шаг ${index + 1} ·`);
      expect(card.textContent).toContain(LEARNING_PATH_V1[index].description);
    } else {
      expect(card.querySelector("p")?.textContent).not.toMatch(/^Шаг /);
    }
  }
  return cards;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("Choose Practice stable catalog", () => {
  it("links all six rehearsal Packs only in admitted local mode", () => {
    readiness.ready = false;
    const container = document.createElement("div");
    admission.mathBatchA = true;
    container.innerHTML = renderToStaticMarkup(<ChoosePracticePage />);
    const rehearsal = container.querySelector(
      'section[aria-labelledby="math-batch-a-packs"]',
    );
    expect(
      Array.from(rehearsal!.querySelectorAll("article a"), (link) =>
        link.getAttribute("href"),
      ),
    ).toEqual(MATH_BATCH_A_PACKS.map(({ id }) => packHref(id)));
    admission.mathBatchA = false;
    container.innerHTML = renderToStaticMarkup(<ChoosePracticePage />);
    catalog(container);
  });
  it("offers the whole catalog while personalized storage is unavailable", () => {
    readiness.ready = false;
    const container = document.createElement("div");
    container.innerHTML = renderToStaticMarkup(<ChoosePracticePage />);
    catalog(container);
    const summary = container.querySelector(
      '[aria-labelledby="learning-path-title"]',
    )!;
    expect(summary.textContent).toContain("Отметки пути пока недоступны");
    expect(summary.querySelector("a, button")).toBeNull();
    expect(readServerLearningPath).not.toHaveBeenCalled();
  });
  it("renders eighteen editorial Packs and fourteen additional Packs before any reads resolve", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToStaticMarkup(<ChoosePracticePage />);
    catalog(container);
    expect(container.textContent).toContain("Загружаем отметки пути");
    expect(container.textContent).toContain(
      "Если тренировка уже начата, сначала заверши её",
    );
    expect(container.textContent).toContain("На главную");
    expect(container.querySelector('a[href="/simulation"]')).toBeNull();
  });

  it("retains catalog and focus as readiness changes without showing stale progress", async () => {
    readiness.ready = false;
    vi.mocked(readServerLearningPath).mockResolvedValue(["pack-a"]);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const render = () => act(async () => root.render(<ChoosePracticePage />));
    try {
      await render();
      const before = catalog(container);
      const link = before[18].querySelector("a")!;
      link.focus();
      expect(readVerifiedPracticeSessionSnapshot).not.toHaveBeenCalled();
      expect(readServerLearningPath).not.toHaveBeenCalled();
      readiness.ready = true;
      await render();
      expect(catalog(container)).toEqual(before);
      expect(container.textContent).toContain(
        "Сохранённые завершения: 1 из 18",
      );
      readiness.ready = false;
      await render();
      expect(catalog(container)).toEqual(before);
      expect(container.textContent).not.toContain("Сохранённые завершения:");
      expect(document.activeElement).toBe(link);
    } finally {
      await act(async () => root.unmount());
    }
  });

  it("loads the compact next step without inserting, moving or replacing Pack cards or keyboard focus", async () => {
    const read = deferred<readonly PackId[]>();
    vi.mocked(readServerLearningPath).mockReturnValue(read.promise);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    try {
      await act(async () => root.render(<ChoosePracticePage />));
      const before = catalog(container);
      const summary = container.querySelector(
        '[aria-labelledby="learning-path-title"]',
      )!;
      const slots = [...summary.querySelectorAll("p, div")];
      const link = before[3].querySelector("a")!;
      link.focus();
      await act(async () => read.resolve(["pack-a"]));
      expect(catalog(container)).toEqual(before);
      expect(
        container.querySelector('[aria-labelledby="learning-path-title"]'),
      ).toBe(summary);
      expect([...summary.querySelectorAll("p, div")]).toEqual(slots);
      expect(document.activeElement).toBe(link);
      expect(summary.textContent).toContain("Сохранённые завершения: 1 из 18");
      expect(summary.querySelector("a")?.getAttribute("href")).toBe(
        packHref("pack-j"),
      );
      expect(summary.querySelector("a")?.getAttribute("aria-label")).toBe(
        `Выбрать набор «${packById("pack-j")!.name}»`,
      );
    } finally {
      await act(async () => root.unmount());
    }
  });

  it("keeps all Packs available through error, retry loading and recovery without false completion counts", async () => {
    const first = deferred<readonly PackId[]>();
    const retry = deferred<readonly PackId[]>();
    vi.mocked(readServerLearningPath)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(retry.promise);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    try {
      await act(async () => root.render(<ChoosePracticePage />));
      const before = catalog(container);
      const summary = container.querySelector(
        '[aria-labelledby="learning-path-title"]',
      )!;
      await act(async () => first.reject(new Error("offline")));
      expect(catalog(container)).toEqual(before);
      expect(summary.querySelector('[role="alert"]')?.textContent).toContain(
        "Все наборы ниже всё равно доступны",
      );
      expect(summary.textContent).not.toContain("0 из 18");
      const retryButton = container.querySelector("button")!;
      retryButton.focus();
      await act(async () => retryButton.click());
      expect(document.activeElement).toBe(retryButton);
      expect(retryButton.disabled).toBe(true);
      expect(catalog(container)).toEqual(before);
      expect(summary.textContent).toContain("Загружаем отметки пути");
      await act(async () => retry.resolve(["pack-a", "pack-j"]));
      expect(catalog(container)).toEqual(before);
      expect(summary.textContent).toContain("Сохранённые завершения: 2 из 18");
      expect(summary.querySelector("a")?.getAttribute("href")).toBe(
        packHref("pack-h"),
      );
      expect(document.activeElement).toBe(summary.querySelector("h2"));
      expect(container.querySelectorAll("article")).toHaveLength(32);
    } finally {
      await act(async () => root.unmount());
    }
  });
});

import { afterEach, expect, it, vi } from "vitest";
import { readTaskCatalog, selectedPracticePlan } from "./task-catalog";
import { validateCorePracticePlan } from "../application/completed-practice-episode";
import { getProblemDefinition } from "./problem-catalog";

vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllEnvs());

it("projects only admitted, learner-safe filter metadata for all released courses", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_TARGET_ENV", "production");

  const courses = [
    ["mathematics", 102],
    ["russian", 60],
    ["informatics", 150],
    ["literature", 100],
  ] as const;
  for (const [subject, count] of courses) {
    const tasks = readTaskCatalog(subject);
    expect(tasks).toHaveLength(count);
    expect(new Set(tasks.map(({ id }) => id)).size).toBe(count);
    for (const task of tasks) {
      expect(Object.keys(task).sort()).toEqual([
        "band",
        "id",
        "skill",
        "title",
        "topic",
      ]);
      expect(task.topic).toBeTruthy();
      expect(task.skill).toBeTruthy();
      expect([0, 1, 2, null]).toContain(task.band);
      expect(getProblemDefinition(task.id).subject).toBe(subject);
      const plan = selectedPracticePlan(subject, task.id);
      expect(plan).not.toBeNull();
      expect(validateCorePracticePlan(plan)).toEqual(plan);
    }
    for (const band of [0, 1, 2])
      expect(tasks.some((task) => task.band === band)).toBe(true);
  }
  expect(selectedPracticePlan("literature", "lit5-18")).toBeNull();
  expect(selectedPracticePlan("literature", "lit5-101")).not.toBeNull();
  expect(selectedPracticePlan("mathematics", "ru5-01")).toBeNull();
  expect(
    readTaskCatalog("mathematics").find(
      ({ id }) => id === "alternating-queue-swaps",
    )?.skill,
  ).toBe("Перебирать случаи без повторов");
  expect(
    readTaskCatalog("mathematics").find(({ id }) => id === "winter-day-number")
      ?.skill,
  ).toBe("Связывать величины");
});

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Home from "../../page";
import CourseLayout from "./layout";
import { CourseNavigation } from "./course-navigation";
import { readCoursePath } from "../../../modules/practice/ui/course-routes";

vi.mock("server-only", () => ({}));

afterEach(() => vi.unstubAllEnvs());

function layout(grade: string, subject: string) {
  return CourseLayout({
    params: Promise.resolve({ grade, subject }),
    children: "workspace",
  });
}

it("lists and admits only the currently supported courses", async () => {
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("RUSSIAN_PRACTICE_TEST_ENABLED", "false");
  vi.stubEnv("INFORMATICS_PRACTICE_TEST_ENABLED", "true");
  vi.stubEnv("LITERATURE_PRACTICE_TEST_ENABLED", "false");

  const markup = renderToStaticMarkup(<Home />);
  expect(markup).toContain('href="/5/mathematics"');
  expect(markup).toContain('href="/5/informatics"');
  expect(markup).not.toContain('href="/5/russian"');
  expect(markup).not.toContain('href="/5/literature"');
  await expect(layout("5", "literature")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );

  vi.stubEnv("LITERATURE_PRACTICE_TEST_ENABLED", "true");
  expect(renderToStaticMarkup(<Home />)).toContain('href="/5/literature"');
  await expect(layout("5", "literature")).resolves.toBe("workspace");

  await expect(layout("5", "informatics")).resolves.toBe("workspace");
  await expect(layout("5", "russian")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  await expect(layout("6", "mathematics")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
});

it("marks the course section and links to shared Journey", () => {
  const markup = renderToStaticMarkup(
    <CourseNavigation subject="russian" section="/history" />,
  );
  expect(markup).toContain('aria-current="page" href="/5/russian/history"');
  expect(markup).toContain('href="/5/russian/practice"');
  expect(markup).toContain('href="/journey"');
  expect(readCoursePath("/5/russian/history")).toEqual({
    subject: "russian",
    section: "history",
  });
  expect(readCoursePath("/5/russian/history/extra")).toBeNull();
});

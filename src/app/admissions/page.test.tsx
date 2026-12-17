import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Home from "../page";
import AdmissionsPage from "./page";
import SupervisedPracticePage from "./[subject]/page";

vi.mock("server-only", () => ({}));
vi.mock("../identity/learner-identity-gate", () => ({
  default: ({
    children,
    required,
  }: {
    children: React.ReactNode;
    required?: boolean;
  }) => <div data-identity-required={required}>{children}</div>,
}));
vi.mock("../practice/practice-page-content", () => ({
  PracticePageContent: ({
    subject,
    workspaceCourse,
    admissions,
  }: {
    subject: string;
    workspaceCourse?: string;
    admissions?: true;
  }) => (
    <div
      data-admissions={admissions}
      data-subject={subject}
      data-workspace={workspaceCourse}
    />
  ),
}));

afterEach(() => vi.unstubAllEnvs());

const open = (subject: string) =>
  SupervisedPracticePage({ params: Promise.resolve({ subject }) });

function localFlags() {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("VERCEL_TARGET_ENV", undefined);
  vi.stubEnv("INFORMATICS_PRACTICE_TEST_ENABLED", "true");
  vi.stubEnv("LITERATURE_PRACTICE_TEST_ENABLED", "true");
  vi.stubEnv("INFORMATICS_BANK_V2_TEST_ENABLED", undefined);
  vi.stubEnv("LITERATURE_BANK_V2_TEST_ENABLED", undefined);
  vi.stubEnv("RUSSIAN_PRACTICE_TEST_ENABLED", undefined);
}

it("hides closed routes and rejects direct requests, independently per subject", async () => {
  localFlags();
  expect(renderToStaticMarkup(<Home />)).not.toContain('href="/admissions"');
  expect(AdmissionsPage).toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  await expect(open("informatics")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );

  vi.stubEnv("INFORMATICS_BANK_V2_TEST_ENABLED", "true");
  expect(renderToStaticMarkup(<Home />)).toContain('href="/admissions"');
  const markup = renderToStaticMarkup(<AdmissionsPage />);
  expect(markup).toContain('href="/admissions/informatics"');
  expect(markup).toContain("tasks-math-5-sch-msk-25-26.pdf#page=1");
  expect(markup).not.toContain('href="/admissions/literature"');
  expect(markup).not.toContain('href="/admissions/russian"');
  const admitted = renderToStaticMarkup(await open("informatics"));
  expect(admitted).toContain('data-identity-required="true"');
  expect(admitted).toContain(
    'data-admissions="true" data-subject="informatics" data-workspace="informatics"',
  );
  await expect(open("literature")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  await expect(open("mathematics")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );

  vi.stubEnv("LITERATURE_BANK_V2_TEST_ENABLED", "true");
  vi.stubEnv("RUSSIAN_PRACTICE_TEST_ENABLED", "true");
  const allRoutes = renderToStaticMarkup(<AdmissionsPage />);
  expect(allRoutes).toContain('href="/admissions/literature"');
  expect(allRoutes).toContain('href="/admissions/russian"');
  expect(allRoutes).toContain("tasks-litr-5-sch-msk-25-26.pdf#page=6");
  expect(allRoutes).not.toContain("Олицетворение");
});

it("requires the existing hosted admission contracts and stays closed in Production", async () => {
  localFlags();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_TARGET_ENV", "preview");
  vi.stubEnv("INFORMATICS_PRACTICE_HOSTED_ADMISSION", "preview");
  vi.stubEnv("INFORMATICS_BANK_V2_HOSTED_ADMISSION", "preview");
  vi.stubEnv("LITERATURE_PRACTICE_HOSTED_ADMISSION", "preview");
  vi.stubEnv("LITERATURE_BANK_V2_HOSTED_ADMISSION", undefined);
  vi.stubEnv("RUSSIAN_PRACTICE_HOSTED_ADMISSION", "preview");
  await expect(open("informatics")).resolves.toBeDefined();
  await expect(open("russian")).resolves.toBeDefined();
  await expect(open("literature")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_TARGET_ENV", "production");
  expect(AdmissionsPage).toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  await expect(open("informatics")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  await expect(open("russian")).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
});

it("opens only the selected supervised Preview route with ordinary banks closed", async () => {
  localFlags();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_TARGET_ENV", "preview");
  vi.stubEnv("INFORMATICS_PRACTICE_HOSTED_ADMISSION", undefined);
  vi.stubEnv("INFORMATICS_SUPERVISED_HOSTED_ADMISSION", "preview");
  const markup = renderToStaticMarkup(<Home />);
  expect(markup).toContain('href="/admissions"');
  expect(markup).not.toContain('href="/5/informatics"');
  expect(renderToStaticMarkup(await open("informatics"))).not.toContain(
    'href="/5/informatics"',
  );
  await expect(open("russian")).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  await expect(open("literature")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_TARGET_ENV", "production");
  await expect(open("informatics")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
});

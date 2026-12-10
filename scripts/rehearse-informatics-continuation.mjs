import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
const { Client } = require("pg");
const origin = process.env.CANONICAL_TEST_ORIGIN;
const database = process.env.DATABASE_TEST_URL;
for (const value of [origin, database]) {
  assert(value, "Explicit disposable loopback origin and database required");
  assert(["127.0.0.1", "localhost"].includes(new URL(value).hostname));
}

const practice = new URL("/5/informatics/practice", origin).href;
const draftKey = "olympiad-trainer:practice-session";
const outboxKey = "olympiad-trainer:practice-server-finish-request";
const nextLabel = "Следующая задача";
const advanceError = "Не удалось перейти к следующей задаче. Попробуй ещё раз.";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });

const db = new Client({ connectionString: database });
await db.connect();
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE,
  headless: true,
});

function readRecord(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("olympiad-trainer:learner-canonical-v1");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const record = database
            .transaction("learner")
            .objectStore("learner")
            .get("binding");
          record.onerror = () => reject(record.error);
          record.onsuccess = () => {
            resolve(record.result);
            database.close();
          };
        };
      }),
  );
}

async function openAnsweredDraft() {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(practice);
  await heading(page, "Журнал сигналов").waitFor();
  await page.getByRole("checkbox", { name: "зелёный", exact: true }).check();
  await button(page, "Проверить").click();
  await button(page, nextLabel).waitFor();

  const other = await context.newPage();
  await other.goto(practice);
  await button(other, nextLabel).waitFor();
  return { context, page, other };
}

try {
  const { context, page, other } = await openAnsweredDraft();
  const before = await readRecord(page);
  await button(other, "Сохранить и выйти").click();
  await other.waitForURL((url) => url.href !== practice);
  const afterPause = await readRecord(page);
  assert(afterPause.revision > before.revision);
  assert.equal(afterPause.payloads[draftKey], before.payloads[draftKey]);

  await button(page, nextLabel).click();
  await heading(page, "Три команды").waitFor();
  const advanced = JSON.parse((await readRecord(page)).payloads[draftKey]);
  assert.equal(advanced.activeProblemIndex, 1);
  assert.equal(advanced.completedResults.length, 1);
  assert.equal(
    advanced.completedResults[0].summary.outcome,
    "eventually-correct",
  );

  await page.getByRole("textbox", { name: "Ответ", exact: true }).fill("12");
  await button(page, "Проверить").click();
  await button(page, nextLabel).waitFor();

  const finishBodies = [];
  await page.route("**/*", async (route) => {
    const request = route.request();
    const body = request.postData();
    if (request.method() !== "POST" || !body?.includes('"facts"')) {
      await route.continue();
      return;
    }
    finishBodies.push(body);
    if (finishBodies.length === 1) {
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      await route.abort("failed");
    } else {
      await route.continue();
    }
  });
  await button(page, "Завершить").click();
  await page.getByRole("alert").filter({ hasText: "Не удалось" }).waitFor();
  const pending = await readRecord(page);
  assert(pending.payloads[outboxKey]);
  await page.reload();
  await heading(page, "Три команды").waitFor();
  const restored = await readRecord(page);
  assert.equal(restored.payloads[draftKey], pending.payloads[draftKey]);
  assert.equal(restored.payloads[outboxKey], pending.payloads[outboxKey]);
  await button(page, "Завершить").click();
  await page.waitForURL(/\/practice\/summary\?session=/);
  await page.getByText("+20 XP", { exact: true }).waitFor();
  assert.deepEqual(finishBodies, [finishBodies[0], finishBodies[0]]);
  const { rows } = await db.query(
    `select count(*)::int as receipts, count(a.session_id)::int as awards,
            sum(a.earned_xp)::int as xp
       from practice_finish_receipts r
       left join practice_journey_awards a using (learner_id, session_id)
      where r.session_id = $1 and r.subject = 'informatics'`,
    [advanced.sessionId],
  );
  assert.deepEqual(rows, [{ receipts: 1, awards: 1, xp: 20 }]);
  await context.close();
  console.log(
    "PASS: identical draft advanced without reload; Finish replay awarded XP once",
  );

  const stale = await openAnsweredDraft();
  await button(stale.other, nextLabel).click();
  await heading(stale.other, "Три команды").waitFor();
  await stale.other
    .getByRole("textbox", { name: "Ответ", exact: true })
    .fill("7");
  await button(stale.other, "Сохранить и выйти").click();
  await stale.other.waitForURL((url) => url.href !== practice);
  const saved = await readRecord(stale.page);
  assert.equal(JSON.parse(saved.payloads[draftKey]).rawAnswer, "7");
  for (let attempt = 0; attempt < 2; attempt++) {
    await button(stale.page, nextLabel).click();
    await stale.page.getByText(advanceError, { exact: true }).waitFor();
    await button(stale.page, nextLabel).waitFor({ state: "visible" });
  }
  const protectedRecord = await readRecord(stale.page);
  assert.equal(protectedRecord.payloads[draftKey], saved.payloads[draftKey]);
  assert.equal(protectedRecord.revision, saved.revision);
  await stale.page.reload();
  await heading(stale.page, "Три команды").waitFor();
  assert.equal(
    await stale.page
      .getByRole("textbox", { name: "Ответ", exact: true })
      .inputValue(),
    "7",
  );
  await stale.context.close();
  console.log(
    "PASS: stale tab preserved newer draft across retries and reload",
  );
} finally {
  await browser.close();
  await db.end();
}

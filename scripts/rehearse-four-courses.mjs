import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
const { Client } = require("pg");
const origin = process.env.CANONICAL_TEST_ORIGIN;
const database = process.env.DATABASE_TEST_URL;
for (const value of [origin, database]) {
  const url = new URL(value);
  assert(["127.0.0.1", "localhost"].includes(url.hostname));
  assert(!url.search);
}
const db = new Client({ connectionString: database });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE,
});
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function readDraft(page) {
  return page.evaluate(
    (key) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("olympiad-trainer:learner-canonical-v1");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const query = request.result
            .transaction("learner")
            .objectStore("learner")
            .get("binding");
          query.onsuccess = () => {
            const bytes = query.result?.payloads[key];
            resolve(bytes ? JSON.parse(bytes) : null);
            request.result.close();
          };
          query.onerror = () => reject(query.error);
        };
      }),
    "olympiad-trainer:practice-session",
  );
}

try {
  await db.connect();
  for (const subject of [
    "mathematics",
    "russian",
    "informatics",
    "literature",
  ]) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    const base = "/5/" + subject;
    await page.goto(origin);
    await page.locator('a[href="' + base + '"]').click();
    await page
      .locator('a[href="' + base + '/practice"]')
      .first()
      .click();
    if (subject === "mathematics") {
      await page.locator('input[name="practice-length"][value="3"]').check();
      await button(page, "Подобрать задачи").click();
    }
    await button(page, "Проверить").waitFor();
    const input = page.getByRole("textbox").first();
    if (await input.count()) await input.fill("999");
    else await page.getByRole("checkbox").first().check();
    await button(page, "Проверить").click();
    await button(page, "Подсказка").click();
    await page.getByText("Подсказка 1", { exact: true }).waitFor();
    const state = await readDraft(page);
    await page.reload();
    await page.getByText("Подсказка 1", { exact: true }).waitFor();
    assert.equal((await readDraft(page)).sessionId, state.sessionId);
    for (let i = 1; i <= 3; i++) {
      await page.getByText("Задача " + i + " из 3", { exact: true }).waitFor();
      await button(page, "Пропустить задачу").click();
    }
    await button(page, "Завершить тренировку").click();
    await page.waitForURL(/summary/);
    await page.goto(origin + base + "/progress");
    await page.getByText("Мой прогресс", { exact: true }).waitFor();
    const { rows } = await db.query(
      `
SELECT coalesce(r.subject, 'mathematics') AS subject, a.earned_xp AS xp,
 e.episode_facts->'problems'->0->'hintLevelsExposed' AS hints
 FROM practice_finish_receipts r
 JOIN practice_completed_episodes e USING (learner_id,session_id)
 JOIN practice_journey_awards a USING (learner_id,session_id)
 WHERE r.session_id=$1`,
      [state.sessionId],
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].subject, subject);
    assert.deepEqual(rows[0].hints, ["focus"]);
    assert(rows[0].xp > 0);
    await page
      .getByText(rows[0].xp + " XP", { exact: true })
      .first()
      .waitFor();
    console.log(subject, "PASS");
    await page.close();
  }
} finally {
  await browser.close();
  await db.end();
}

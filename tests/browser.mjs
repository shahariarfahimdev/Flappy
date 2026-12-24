import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import fs from "node:fs";
const f = await fixture();
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.on("dialog", (d) => d.accept());
  await page.goto(f.url);
  await page.locator("input[type=password]").fill(f.key);
  await page.getByText("Unlock dashboard").click();
  await page.locator("nav").waitFor();
  fs.mkdirSync("test-results", { recursive: true });
  const nav = async (title) => {
    if (!(await page.locator("nav").isVisible()))
      await page.getByTitle("Menu", { exact: true }).click();
    await page.locator('nav button[title="' + title + '"]').click();
    await page
      .locator("header h2")
      .getByText(title, { exact: true })
      .or(page.locator("header h2").filter({ hasText: title }))
      .first()
      .waitFor();
  };
  for (const [width, height] of [
    [1440, 940],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    for (const title of await page
      .locator("nav button")
      .evaluateAll((btns) => btns.map((b) => b.title))) {
      await nav(title);
      await page.waitForTimeout(320);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        true,
        title + " overflow at " + width,
      );
      assert.ok(await page.locator(".content section").count(), title);
      if (title === "Overview")
        await page.screenshot({
          path: "test-results/" + width + ".png",
          fullPage: true,
        });
    }
    console.log("13 pages checked at width", width);
  }
  await nav("Computer Control");
  const permission = page.getByLabel("Open calculator permission");
  await permission.selectOption("dashboard");
  await page.locator(".event button:enabled").first().waitFor();
  await permission.selectOption("off");
  await nav("Task Manager");
  await page.getByLabel("Title", { exact: true }).fill("Practice questions");
  await page.getByText("Save task").click();
  await page.getByText("Practice questions", { exact: true }).waitFor();
  await page.getByTitle("Toggle completion").click();
  await page.locator(".checked").waitFor();
  await nav("Knowledge Center");
  await page.getByText("Add starter guides").click();
  await page.getByText("Local library · 3").waitFor();
  await page.getByText("Preview", { exact: true }).first().click();
  await page.getByText("Close preview").waitFor();
  await page.getByLabel("Search documents").fill("inheritance");
  await page.getByText("Search", { exact: true }).click();
  await page.getByText("Ask this file").first().waitFor();
  await page.getByText("Ask all files").click();
  await page.getByText("Using entire library").waitFor();
  await page.getByTitle("Send", { exact: true }).click();
  await page
    .locator(".message.assistant")
    .filter({ hasText: "Java basics.md" })
    .waitFor();
  await page.getByText("New chat", { exact: true }).click();
  await nav("Memory Center");
  await page.getByText("Review my messages").click();
  await page.getByText("Save fact", { exact: true }).first().click();
  await page.getByText("Memory saved", { exact: true }).waitFor();
  await page.locator("textarea").fill("Likes tea");
  await page.getByText("Save permanent memory").click();
  await page.getByText("Likes tea", { exact: true }).waitFor();
  await nav("AI Chat");
  await page.getByLabel("Message", { exact: true }).fill("hello");
  await page.getByTitle("Send", { exact: true }).click();
  await page
    .locator(".message strong")
    .getByText("Markdown")
    .or(page.locator(".message strong"))
    .first()
    .waitFor();
  assert.equal(await page.locator(".message script").count(), 0);
  await page.getByTitle("Emergency stop", { exact: true }).click();
  await page.getByTitle("Resume", { exact: true }).waitFor();
  await page.getByTitle("Resume", { exact: true }).click();
  await page.getByTitle("Emergency stop", { exact: true }).waitFor();
  await page.getByTitle("Switch theme").click();
  await page.locator(".light").waitFor();
  assert.deepEqual(errors, []);
  console.log("Browser forms, chat rendering, stop, resume and theme passed");
} finally {
  await browser?.close();
  await f.close();
}

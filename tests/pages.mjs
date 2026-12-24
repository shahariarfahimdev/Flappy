import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import express from "express";
const online = process.argv.includes("--online");
const app = express();
app.use("/Flappy", express.static("."));
const server = http.createServer(app);
if (!online) await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = online
  ? "https://shahariarfahimdev.github.io/Flappy/"
  : "http://127.0.0.1:" + server.address().port + "/Flappy/";
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.setDefaultTimeout(7500);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.on("request", (r) => {
      if (!r.url().startsWith(base) || r.method() !== "GET")
        errors.push("unexpected " + r.url());
    });
    await page.goto(base);
    await page.getByText("Try the live demo").waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await page.evaluate(() =>
        Array.from(document.images).every((i) => i.naturalWidth > 0),
      ),
    );
    const fit = async () =>
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "overflow " + width,
      );
    await fit();
    fs.mkdirSync("test-results", { recursive: true });
    if (width !== 320)
      await page.screenshot({ path: "test-results/pages-" + width + ".png" });
    await page.getByText("Try the live demo").click();
    const tab = (name) => page.locator('[data-tab="' + name + '"]').click();
    const submit = async (id, text) => {
      const i = page.locator("#" + id + " input");
      await i.fill(text);
      await i.press("Enter");
    };
    const answer = async (s) => {
      await page.locator("#log p").last().filter({ hasText: s }).waitFor();
    };
    await tab("memory");
    await submit("remember", "I love mangoes");
    await fit();
    await tab("task");
    await submit("add", "Read a book");
    await fit();
    await tab("chat");
    await page.getByText("Plan my day").click();
    await answer("Read a book");
    await page.getByText("What do I like?",{exact:true}).click();
    await answer("mangoes");
    await tab("book");
    await page.locator("#query").fill("inheritance");
    await page.getByText("Quiz me", { exact: true }).click();
    await submit("ask", "extends");
    await answer("Correct!");
    await tab("pc");
    await fit();
    await page.getByLabel("Allow Open calculator").check();
    await page.getByText("Run preview").first().click();
    assert.match(await page.locator("#result").innerText(), /Preview only/);
    await page.locator("#reset").click();
    await submit("ask", "Open calculator");
    await answer("Permission off");
    await submit("ask", "Remember <img src=x>");
    await tab("memory");
    assert.equal(await page.locator("#facts img").count(), 0);
    await fit();
    assert.deepEqual(errors, []);
    console.log(width, "passed", base);
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}

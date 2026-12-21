// Record the real app only on the disposable Compose test stack.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
const dest = resolve(".preview/tour");
mkdirSync(dest, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || "chrome",
});
const page = await browser.newPage({
  viewport: { width: 1600, height: 900 },
  baseURL: "http://127.0.0.1:33621",
  reducedMotion: "reduce",
});
page.setDefaultTimeout(7500);
const btn = (name) => page.getByRole("button", { name, exact: true });
const label = (name) => page.getByLabel(name, { exact: true });
const title = "Coastal field notes";
const row = page.locator(".list-item").filter({ hasText: title }).first();
const dialog = page.getByRole("dialog");
const click = async (locator) => {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (box)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
      steps: 9,
    });
  await locator.click();
};
const press = (name) => click(btn(name));
const fill = (name, value) => label(name).fill(value);
const scenes = [];
async function scene(work) {
  const frames = [],
    i = scenes.length;
  let running = true;
  console.log("Recording", i);
  const film = (async () => {
    do {
      const before = performance.now();
      const file = "shot-" + i + "-" + frames.length + ".jpg";
      await page.screenshot({
        path: dest + "/" + file,
        type: "jpeg",
        quality: 95,
      });
      frames.push(file);
      await delay(Math.max(0, 100 - (performance.now() - before)));
    } while (running);
  })();
  try {
    await work();
    await delay(850);
  } finally {
    running = false;
    await film;
  }
  scenes.push(frames);
}
try {
  await page.goto("/");
  await page.locator(".pitch").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await scene(async () => {
    await delay(650);
  });
  await page.goto("/?login=1");
  await btn("Try Brand demo").waitFor();
  await page.evaluate(() => {
    const dot = document.createElement("div");
    dot.style.cssText =
      "width:24px;height:24px;background:#ff985da6;border:2px solid white;border-radius:100%;pointer-events:none;position:fixed;z-index:9999;left:-30px;box-shadow:0 1px 5px #0e201f55";
    document.body.append(dot);
    document.addEventListener("pointermove", (e) => {
      dot.style.left = e.clientX - 12 + "px";
      dot.style.top = e.clientY - 12 + "px";
    });
  });
  await scene(async () => {
    await press("Try Brand demo");
    await btn("New campaign").waitFor();
    await delay(800);
  });
  await scene(async () => {
    await press("New campaign");
    await fill("Campaign title", title);
    await fill(
      "Creative brief",
      "Film a coastal walk. Show the camera sling in motion and end with a close-up of the clasp.",
    );
    await label("Deadline (local time)").click();
    await page.locator(".rdp-button_next").click();
    await page.locator(".rdp-day_button").nth(12).click();
    await press("Set deadline");
  });
  await scene(async () => {
    await fill("Total budget (USD)", "16.25");
    await label("Payment model").click();
    await page.getByRole("option", { name: "Base rate + CPM" }).click();
    await fill("Base rate (USD)", "10");
    await fill("CPM (USD)", "2.50");
    await fill("Minimum views", "1000");
    await btn("Create draft").scrollIntoViewIfNeeded();
  });
  await scene(async () => {
    await press("Create draft");
    await btn("Activate campaign").waitFor();
    await delay(550);
    await press("Activate campaign");
    await dialog.waitFor({ state: "detached" });
  });
  const submit = async () => {
    await press("View brief");
    await delay(550);
    await press("Submit video");
  };
  await scene(async () => {
    await press("Switch to creator");
    await fill("Search campaigns", title);
    await delay(500);
    await submit();
  });
  const upload = async (n, views) => {
    await fill("Video URL", "https://www.youtube.com/watch?v=cpDemoVid0" + n);
    await fill("Reported views", views);
    await fill("Notes (optional)", n === 1 ? "Take A" : "Take B");
    await btn("Submit for review").scrollIntoViewIfNeeded();
  };
  await scene(async () => {
    await upload(1, "999");
    await press("Submit for review");
    await page.getByRole("alertdialog").waitFor();
  });
  await scene(async () => {
    await page.keyboard.press("Escape");
    await fill("Reported views", "2500");
    await delay(750);
    await press("Submit for review");
    await dialog.waitFor({ state: "detached" });
  });
  await scene(async () => {
    await fill("Search campaigns", title);
    await submit();
    await upload(2, "2500");
    await press("Submit for review");
    await dialog.waitFor({ state: "detached" });
  });
  await scene(async () => {
    await press("Switch to brand");
    await row.click();
    await btn("Approve · $16.25").waitFor();
  });
  await scene(async () => {
    await press("Approve · $16.25");
    await dialog.waitFor({ state: "detached" });
    await delay(750);
    await row.click();
    await btn("Increase budget").waitFor();
  });
  await scene(async () => {
    await press("Increase budget");
    await delay(800);
    await press("Cancel");
    await press("Close");
  });
  await scene(async () => {
    await page.getByRole("link", { name: /^Payouts/ }).click();
    await row.click();
    await press("Mark as paid");
    await delay(520);
    await press("Confirm payment");
    await dialog.waitFor({ state: "detached" });
  });
  await scene(async () => {
    await press("Switch to creator");
    await page.getByRole("link", { name: /^Earnings/ }).click();
    await row.click();
    await dialog.getByText("Paid", { exact: true }).first().waitFor();
  });
  await page.goto("/case/index.html#data");
  await page.evaluate(() => document.fonts.ready);
  await scene(async () => {
    await delay(800);
  });
  writeFileSync(dest + "/frames.json", JSON.stringify(scenes));
  console.log(scenes.map((f) => f.length));
} catch (e) {
  await page.screenshot({ path: dest + "/error.png" });
  console.log((await page.locator("body").innerText()).slice(-660));
  throw e;
} finally {
  await browser.close();
}

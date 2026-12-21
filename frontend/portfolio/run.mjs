// Run from the repository with npm --prefix frontend run demo:p01.
// All HTTP requests target a dedicated loopback port. No changes to the main stack.
import { chromium, expect } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import assert from "node:assert/strict";
import { render } from "./render.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const project = "cp-p01-" + randomBytes(6).toString("hex");
const options = {
  cwd: root,
  windowsHide: true,
  env: {
    ...process.env,
    POSTGRES_USER: "p01",
    POSTGRES_DB: "cp_portfolio",
    POSTGRES_PASSWORD: randomBytes(20).toString("hex"),
  },
};
const args = [
  "compose",
  "--env-file",
  ".env.example",
  "-p",
  project,
  "-f",
  "docker-compose.yml",
  "-f",
  "compose.portfolio.yml",
];
const baseURL = "http://127.0.0.1:33622";
const output = join(root, "frontend", ".preview", project);
const publish = process.argv.includes("--save");
const total = process.argv.includes("--once") ? 1 : 3;
assert(
  !(publish && total !== 3),
  "Published evidence requires three complete runs.",
);
mkdirSync(output, { recursive: true });
const compose = (...cmd) =>
  execFileSync("docker", [...args, ...cmd], {
    ...options,
    stdio: "inherit",
    timeout: 300000,
  });
const gateScript = readFileSync(new URL("./gate.py", import.meta.url));
const terms = {
  budget_cap: "16.25",
  payout_model: "tiered_cpm",
  base_rate: "10.00",
  cpm_rate: "2.50",
  min_views_threshold: 1000,
};
const receipts = [];
const button = (page, name) => page.getByRole("button", { name, exact: true });
const dialog = (page) => page.getByRole("dialog");
const shot = async (page, file) => {
  await page.evaluate(() => document.fonts.ready);
  await dialog(page).screenshot({
    animations: "disabled",
    path: join(output, file + ".png"),
  });
};

async function call(ctx, method, path, data) {
  const response = await ctx.request.fetch("/api/v1/" + path, {
    method,
    data,
    headers: { Origin: baseURL },
    maxRedirects: 0,
    timeout: 25000,
  });
  assert(
    response.ok(),
    method + " " + path + " failed (" + response.status() + ")",
  );
  return response.json();
}
const get = (ctx, path) => call(ctx, "GET", path);
const post = (ctx, path, data) => call(ctx, "POST", path, data);
const patch = (ctx, path, data) => call(ctx, "PATCH", path, data);

async function account(browser, name, role) {
  const ctx = await browser.newContext({
    baseURL,
    viewport: { width: 1366, height: 1040 },
    reducedMotion: "reduce",
    timezoneId: "UTC",
  });
  ctx.setDefaultTimeout(13000);
  const user = await post(ctx, "auth/register", {
    role,
    email: name + "@example.org",
    password: randomBytes(16).toString("hex"),
    full_name: name,
  });
  return { ctx, user };
}

async function submit(creator, letter, capture) {
  const page = await creator.ctx.newPage();
  await page.goto("/?view=explore");
  await button(page, "View brief").click();
  await button(page, "Submit video").click();
  await page
    .getByLabel("Video URL")
    .fill("https://www.youtube.com/watch?v=cpDemoVid0" + letter);
  await page.getByLabel("Notes (optional)").fill("Take " + letter);
  const estimates = {};
  for (const [views, amount] of [
    [999, "0.00"],
    [1000, "12.50"],
    [2500, "16.25"],
  ]) {
    await page.getByLabel("Reported views").fill(String(views));
    const value = dialog(page).locator(".estimate strong");
    await expect(value).toHaveText("$" + amount);
    estimates[views] = (await value.innerText()).slice(1);
    if (views === 999) {
      await expect(dialog(page).locator(".shortfall")).toContainText(
        "1 more view",
      );
    } else {
      await expect(dialog(page).locator(".earnings-line").last()).toContainText(
        views === 1000 ? "$2.50" : "$6.25",
      );
    }
    if (capture) await shot(page, "estimate-" + views);
  }
  const response = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/submissions"),
  );
  await button(page, "Submit for review").click();
  const saved = await response;
  assert.equal(saved.status(), 201);
  await expect(dialog(page)).toHaveCount(0);
  const sub = await saved.json();
  await page.close();
  return { estimates, sub };
}

async function showReview(brand, { user }, letter) {
  const page = await brand.ctx.newPage();
  await page.goto("/?view=reviews");
  await page
    .locator(".video-row")
    .filter({ hasText: user.id.slice(0, 6).toUpperCase() })
    .click();
  await expect(dialog(page)).toContainText("Take " + letter);
  await expect(button(page, "Approve · $16.25")).toBeEnabled();
  return page;
}

async function race(pages, subs, campaign) {
  const gate = spawn(
    "docker",
    [...args, "exec", "-T", "backend", "python", "-u", "-", campaign.id],
    { ...options, stdio: ["pipe", "pipe", "inherit"], timeout: 30000 },
  );
  const finished = once(gate, "close");
  let log = "";
  gate.stdout.on("data", (chunk) => {
    log += chunk;
  });
  gate.stdin.end(gateScript);
  try {
    await expect.poll(() => log, { timeout: 10000 }).toContain("locked");
    const responses = await Promise.all(
      pages.map(async (page, i) => {
        const endpoint = "/api/v1/submissions/" + subs[i].id + "/review";
        const [res] = await Promise.all([
          page.waitForResponse(
            (r) =>
              r.url().endsWith(endpoint) && r.request().method() === "PATCH",
            { timeout: 23000 },
          ),
          button(page, "Approve · $16.25").click(),
        ]);
        return { http: res.status(), body: await res.json() };
      }),
    );
    const [exit] = await finished;
    assert.equal(exit, 0);
    assert(
      log.includes("two-waiters"),
      "Expected two blocked PostgreSQL sessions",
    );
    return responses;
  } finally {
    if (gate.exitCode === null) gate.kill();
  }
}

async function round(browser, run) {
  const brand = await account(browser, "Northline", "brand_admin");
  const creators = await Promise.all(
    ["Mina", "Ari"].map((n) => account(browser, n, "creator")),
  );
  const initial = await get(brand.ctx, "analytics/overview");
  assert.equal(initial.budget_cap, "0.00");
  const campaign = await post(brand.ctx, "campaigns", {
    ...terms,
    title: "Trail kit",
    brief: "Show how you pack a rain cover for a day hike.",
    deadline: new Date(Date.now() + 7 * 86400000).toISOString(),
  });
  await patch(brand.ctx, "campaigns/" + campaign.id, { status: "active" });
  const uploads = [
    await submit(creators[0], "A", run === 1),
    await submit(creators[1], "B", false),
  ];
  assert.deepEqual(uploads[0].estimates, uploads[1].estimates);
  const subs = uploads.map((u) => u.sub);
  const pages = await Promise.all(
    creators.map((c, i) => showReview(brand, c, "AB"[i])),
  );
  if (run === 1) {
    for (const [i, page] of pages.entries()) await shot(page, "before-" + i);
  }
  const start = await get(brand.ctx, "analytics/overview");
  assert.equal(start.remaining, "16.25");
  const replies = await race(pages, subs, campaign);
  assert.deepEqual(replies.map((r) => r.http).sort(), [200, 409]);
  const winner = replies.findIndex((r) => r.http === 200);
  const other = 1 - winner;
  assert.equal(replies[winner].body.id, subs[winner].id);
  assert.equal(replies[other].body.code, "insufficient_budget");
  const errorDialog = dialog(pages[other]);
  await expect(errorDialog.getByRole("alert")).toHaveCount(1);
  await expect(button(pages[other], "Increase budget")).toBeEnabled();
  await expect(errorDialog.getByRole("alert")).toContainText(
    "Not enough budget",
  );
  await expect(errorDialog.locator(".badge")).toHaveText("In review");
  await expect(errorDialog).toContainText("Increase the budget by $16.25");
  await expect(dialog(pages[winner])).toHaveCount(0);
  if (run === 1) {
    copyFileSync(
      join(output, "before-" + other + ".png"),
      join(output, "review.png"),
    );
    await shot(pages[other], "conflict");
  }

  const approvals = await get(brand.ctx, "submissions");
  assert.equal(approvals.length, 2);
  const states = subs.map(
    (sub) => approvals.find((s) => s.id === sub.id).status,
  );
  assert.equal(states[winner], "approved");
  assert.equal(states[other], "submitted");
  const summary = await get(brand.ctx, "analytics/overview");
  assert.equal(summary.spent_amount, "16.25");
  assert.equal(summary.remaining, "0.00");
  assert.equal(summary.approved_views, 2500);
  const reviewPath = "submissions/" + subs[winner].id + "/review";
  const payouts = await get(brand.ctx, "payouts");
  assert.equal(payouts.length, 1);
  const [payout] = payouts;
  assert.equal(payout.status, "pending");
  assert.equal(payout.submission_id, subs[winner].id);
  assert.equal(payout.calculated_amount, "16.25");
  assert.equal(
    (await get(creators[winner].ctx, "analytics/overview")).pending,
    "16.25",
  );
  assert.deepEqual(
    await patch(brand.ctx, reviewPath, { status: "approved" }),
    replies[winner].body,
  );
  assert.deepEqual(await get(brand.ctx, "payouts"), payouts);
  const mark = "payouts/" + payout.id + "/mark-paid";
  const paid = await patch(brand.ctx, mark);
  assert(paid.paid_at && paid.status === "paid");
  assert.deepEqual(await patch(brand.ctx, mark), paid);
  assert.deepEqual(await get(brand.ctx, "payouts"), [paid]);
  assert.deepEqual(await get(brand.ctx, "analytics/overview"), summary);
  const income = await get(creators[winner].ctx, "analytics/overview");
  assert.equal(income.pending, "0.00");
  assert.equal(income.paid, "16.25");
  assert.deepEqual(await get(creators[other].ctx, "payouts"), []);
  if (run === 1) {
    const page = await creators[winner].ctx.newPage();
    await page.goto("/?view=earnings");
    await page.locator(".payment-row").click();
    await expect(dialog(page).locator(".badge")).toHaveText("Paid");
    await expect(dialog(page).locator(".settlement-note")).toContainText(
      "counted once",
    );
    await shot(page, "paid");
  }
  return {
    run,
    checkedAt: new Date().toISOString(),
    estimates: uploads[0].estimates,
    startingBudget: start.remaining,
    waitingPostgresSessions: 2,
    videos: replies.map(({ http, body }, i) => ({
      take: "AB"[i],
      http,
      state: states[i],
      error: body.code ?? null,
    })),
    payoutCount: payouts.length,
    pendingBeforePayment: payout.calculated_amount,
    spentAfterPayment: summary.spent_amount,
    remaining: summary.remaining,
    creatorPaid: income.paid,
    repeatApprovalUnchanged: true,
    repeatPaymentUnchanged: true,
  };
}

console.log("Isolated project", project);
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL ?? "chrome",
});
try {
  for (let i = 1; i <= total; i++) {
    console.log("Starting fresh database for run", i);
    try {
      compose(
        "up",
        "-d",
        i === 1 ? "--build" : "--no-build",
        "--wait",
        "--wait-timeout",
        "120",
      );
      const result = await round(browser, i);
      receipts.push(result);
      console.log(JSON.stringify(result));
    } finally {
      try {
        await Promise.all(browser.contexts().map((c) => c.close()));
      } finally {
        compose("down", "--timeout", "3");
      }
    }
  }
} finally {
  await browser.close();
}
const proof = { version: 1, terms, receipts };
writeFileSync(
  join(output, "results.json"),
  JSON.stringify(proof, null, 2) + "\n",
);
render(output);
if (publish) {
  const folder = join(root, "docs", "p01");
  mkdirSync(folder, { recursive: true });
  for (const name of [
    "index.html",
    "results.json",
    "estimate-999.png",
    "estimate-1000.png",
    "estimate-2500.png",
    "review.png",
    "conflict.png",
    "paid.png",
  ]) {
    copyFileSync(join(output, name), join(folder, name));
  }
}
console.log("Verified " + total + " independent run(s). Evidence:", output);

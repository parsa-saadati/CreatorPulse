import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const issues: string[] = [];
  errors.set(page, issues);
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("request", (r) => {
    if (r.url().includes("/api/")) issues.push(r.url());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) issues.push(r.url() + " " + r.status());
  });
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));
async function audit(p: Page) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    );
  });
  const results = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    results.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([]);
}
function controls(p: Page) {
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  const trail = p.locator(".video-row").filter({ hasText: "Trail kit" });
  const nav = async (name: string) => {
    if (p.viewportSize()!.width < 981) {
      await button("Open navigation").click();
      await p.getByRole("menuitem", { name: new RegExp(name) }).click();
    } else
      await p
        .getByRole("link", { name: new RegExp(name) })
        .first()
        .click();
  };
  return { button, nav, trail };
}
async function checkPlayback(p: Page, seconds: number) {
  const movie = p.locator("video");
  await expect
    .poll(() => movie.evaluate((v: HTMLVideoElement) => v.duration))
    .toBe(seconds);
  await expect
    .poll(() => movie.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0.25);
  await movie.evaluate((v: HTMLVideoElement) => {
    v.currentTime = v.duration - 1;
  });
  await expect
    .poll(() => movie.evaluate((v: HTMLVideoElement) => v.ended))
    .toBe(true);
}
test("landing, tour, captions and case study work under the deployment path", async ({
  page: p,
}) => {
  await p.goto("./");
  await expect(p.getByText("Sign in")).toHaveCount(0);
  await expect(p.getByRole("link", { name: "Full-stack app" })).toHaveAttribute(
    "href",
    "https://creatorpulse-ten.vercel.app/",
  );
  await audit(p);
  await p.getByRole("button", { name: "999 views" }).click();
  await expect(p.locator(".shot-receipt")).toContainText("$0.00");
  for (const lang of ["en", "fa"]) {
    if (lang === "fa") await p.getByRole("button", { name: "فارسی" }).click();
    await p.locator(".front-actions button").click();
    const movie = p.locator("video");
    await expect(movie).toHaveAttribute(
      "src",
      new RegExp("/tour/" + lang + ".mp4$"),
    );
    await expect(movie.locator("track")).toHaveAttribute("srclang", lang);
    await checkPlayback(p, 75);
    await p.keyboard.press("Escape");
  }
  await audit(p);
  await p.locator(".deep a").click();
  await expect(p.locator("html")).toHaveAttribute("lang", "fa");
  for (const lang of ["fa", "en"]) {
    if (lang === "en") await p.locator("#lang").click();
    await expect(p.locator(".live-link")).toHaveAttribute(
      "href",
      "https://creatorpulse-ten.vercel.app/demo",
    );
    const demo = p.locator(".demo-link");
    await expect(demo).toHaveText(
      lang === "fa"
        ? "نسخهٔ تعاملی (دموی مرورگری بدون نیاز به ثبت‌نام)"
        : "Interactive Demo (browser-based demo, no sign-up required)",
    );
    await expect(demo).toHaveAttribute(
      "href",
      "https://parsa-saadati.github.io/CreatorPulse/demo/",
    );
    await expect(p.locator("#data")).toContainText("Argon2id");
    await expect(
      p.locator("#evidence a[href='assets/results.json']"),
    ).toBeVisible();
    await p.locator("#watch").click();
    await expect(p.locator("video")).toHaveAttribute(
      "src",
      new RegExp(
        lang === "fa" ? "/CreatorPulse-fa\\.mp4$" : "/CreatorPulse\\.mp4$",
      ),
    );
    await checkPlayback(p, 60);
    await p.keyboard.press("Escape");
  }
});
test("two tabs, independent budgets, repeatable reset and explicit approval", async ({
  page: p,
  context,
}) => {
  const { button, trail } = controls(p);
  await p.goto("./");
  await p.getByText("Try the live demo").click();
  await expect(trail).toHaveCount(2);
  await audit(p);
  await trail.first().click();
  await button("Approve · $16.25").click();
  await expect(trail).toHaveCount(1);
  await p.reload();
  await expect(trail).toHaveCount(1);
  const other = await context.newPage();
  await other.goto("demo/");
  await expect(controls(other).trail).toHaveCount(2);
  await other.close();
  await trail.first().click();
  await button("Increase budget").click();
  await button("Confirm increase").click();
  await expect(button("Approve · $16.25")).toBeVisible();
  await expect(trail).toHaveCount(1);
  await button("Approve · $16.25").click();
  await expect(trail).toHaveCount(0);
  await button("Reset demo").click();
  await button("Cancel").click();
  await expect(trail).toHaveCount(0);
  await button("Reset demo").click();
  await button("Reset changes").click();
  await expect(trail).toHaveCount(2);
});
test("visitor can submit, switch roles, approve and find the receipt", async ({
  page: p,
}) => {
  const { button, nav } = controls(p);
  await p.goto("./");
  await p.getByText("Start as a creator").click();
  await button("View brief").first().click();
  await button("Submit video").click();
  await button("Use sample video with 2,500 views").click();
  await button("Submit for review").click();
  await button("Switch to brand").click();
  await p.locator(".video-row").first().click();
  await button("Approve · $16.25").click();
  await nav("Payouts");
  await p.locator(".payment-row").first().click();
  await button("Mark as paid").click();
  await button("Confirm payment").click();
  await button("Switch to creator").click();
  await nav("Earnings");
  await expect(p.locator(".payment-row").first()).toContainText("Paid");
  await expect(p.locator(".payment-row").first()).toContainText("$16.25");
  await p.reload();
  await expect(p.locator(".payment-row").first()).toContainText("Trail kit");
});

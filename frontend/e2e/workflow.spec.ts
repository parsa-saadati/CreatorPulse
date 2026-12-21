import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
function controls(page: Page) {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const fill = (label: string, value: string) =>
    page.getByLabel(label, { exact: true }).fill(value);
  async function nav(name: string) {
    if (page.viewportSize()!.width < 981) {
      await btn("Open navigation").click();
      await page.getByRole("menuitem", { name: new RegExp(name) }).click();
    } else
      await page
        .getByRole("link", { name: new RegExp(name) })
        .first()
        .click();
  }
  return { btn, fill, nav };
}
test("Registration, login and clean session", async ({ page }) => {
  const { btn, fill } = controls(page);
  const email = randomUUID() + "@example.org";
  await page.goto("/?login=1");
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.getByLabel("Creator", { exact: true }).check();
  await fill("Full name", "Ari King");
  await fill("Email address", email);
  await fill("Password", "aSensibleExample88");
  await btn("Create account").click();
  await expect(
    page.getByRole("heading", { name: "Explore campaigns" }),
  ).toBeVisible();
  await expect(btn("Switch to brand")).toHaveCount(0);
  await page.reload();
  await btn("Account menu").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/?login=1");
  await fill("Email address", email);
  await fill("Password", "aSensibleExample88");
  await btn("Sign in").click();
  await expect(
    page.getByRole("heading", { name: "Explore campaigns" }),
  ).toBeVisible();
});
test("Draft to paid with revision, budget estimate and rollback", async ({
  page,
}, info) => {
  const { btn, fill, nav } = controls(page);
  const title = "River " + info.project.name + " " + Date.now();
  const row = page.locator(".list-item").filter({ hasText: title }).first();
  const dialog = page.getByRole("dialog");
  const close = async () => expect(dialog).toHaveCount(0);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?login=1");
  await btn("Try Brand demo").click();
  await btn("New campaign").click();
  await fill("Campaign title", title);
  await fill("Creative brief", "Film a river trip.");
  await page.getByLabel("Deadline (local time)").click();
  await page.locator(".rdp-button_next").click();
  await page.locator(".rdp-day_button").nth(12).click();
  await btn("Set deadline").click();
  await fill("Total budget (USD)", "500");
  await page.getByLabel("Payment model").click();
  await page.getByRole("option", { name: "Base rate + CPM" }).click();
  await fill("Base rate (USD)", "10");
  await fill("CPM (USD)", "2.50");
  await fill("Minimum views", "1000");
  await btn("Create draft").click();
  await btn("Edit campaign").click();
  await fill("Creative brief", "Show a river trip in 15 seconds.");
  await btn("Save changes").click();
  await btn("Activate campaign").click();
  await close();
  await btn("Switch to creator").click();
  await expect(
    page.getByRole("heading", { name: "Explore campaigns" }),
  ).toBeVisible();
  await expect(page.getByText("Northline Studio")).toHaveCount(0);
  await page.getByLabel("Search campaigns").fill(title);
  await expect(btn("View brief")).toHaveCount(1);
  await btn("View brief").click();
  await expect(dialog).toContainText("15 seconds");
  await btn("Submit video").click();
  await fill("Video URL", "https://youtu.be/example1234");
  await fill("Reported views", "999");
  await expect(dialog.locator(".estimate strong")).toHaveText("$0.00");
  await fill("Reported views", "2500");
  await expect(dialog.locator(".estimate strong")).toHaveText("$16.25");
  await btn("Submit for review").click();
  await close();
  await btn("Switch to brand").click();
  await row.click();
  await btn("Request changes").click();
  await fill("What should change?", "Add captions");
  await btn("Send feedback").click();
  await close();
  await btn("Switch to creator").click();
  await nav("My videos");
  await row.click();
  await expect(dialog).toContainText("Add captions");
  await btn("Revise video").click();
  await fill("Reported views", "3000");
  await btn("Resubmit video").click();
  await close();
  await btn("Switch to brand").click();
  await nav("Review queue");
  await row.click();
  await page.route(
    "**/submissions/*/review",
    (r) =>
      r.fulfill({
        status: 409,
        json: { code: "insufficient_budget", message: "Insufficient funds" },
      }),
    { times: 1 },
  );
  await btn("Approve · $17.50").click();
  await expect(dialog.getByRole("alert")).toContainText("Not enough budget");
  await expect(dialog.locator(".badge")).toHaveText("In review");
  await btn("Approve · $17.50").click();
  await close();
  await nav("Payouts");
  await row.click();
  await btn("Mark as paid").click();
  await btn("Confirm payment").click();
  await close();
  await btn("Switch to creator").click();
  await nav("Earnings");
  await expect(row).toContainText("$17.50");
  await expect(row).toContainText("Paid");
  expect(errors).toEqual([]);
});

import { test, expect } from "@playwright/test";
test("Manage a fixed campaign and reject a submission", async ({ page }) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const fill = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const title = "Coffee " + Date.now();
  const row = page.locator(".list-item").filter({ hasText: title }).first();
  const dialog = page.getByRole("dialog");
  const ready = () => expect(dialog).toHaveCount(0);
  await page.goto("/?login=1");
  await btn("Try Brand demo").click();
  await btn("New campaign").click();
  await fill("Campaign title", title);
  await fill("Creative brief", "Show how to brew coffee.");
  await page.getByLabel("Deadline (local time)").click();
  await page.locator(".rdp-button_next").click();
  await page.locator(".rdp-day_button").nth(12).click();
  await btn("Set deadline").click();
  await fill("Total budget (USD)", "150");
  await fill("Fixed payment (USD)", "15.23");
  await btn("Create draft").click();
  await btn("Activate campaign").click();
  await ready();
  await page.goto("/?view=campaigns");
  await row.click();
  await btn("Pause campaign").click();
  await ready();
  await page.getByRole("link", { name: "Paused", exact: true }).click();
  await row.click();
  await btn("Resume campaign").click();
  await ready();
  await btn("Switch to creator").click();
  await expect(
    page.getByRole("heading", { name: "Explore campaigns" }),
  ).toBeVisible();
  await page.getByLabel("Search campaigns").fill(title);
  await expect(btn("View brief")).toHaveCount(1);
  await btn("View brief").click();
  await btn("Submit video").click();
  await fill("Video URL", "https://example.org/not-video");
  await fill("Reported views", "10");
  await expect(dialog.locator(".estimate strong")).toHaveText("$15.23");
  await btn("Submit for review").click();
  await expect(dialog.getByRole("alert")).toContainText("HTTPS");
  await fill("Video URL", "https://youtu.be/example1234");
  await btn("Submit for review").click();
  await ready();
  await btn("Switch to brand").click();
  await row.click();
  await btn("Reject").click();
  await btn("Confirm rejection").click();
  await expect(dialog.getByRole("alert")).toContainText("Enter feedback");
  await fill("Reason for rejection", "Missing the brew.");
  await btn("Confirm rejection").click();
  await ready();
  await page.goto("/?view=campaigns");
  await row.click();
  await btn("Complete campaign").click();
  await btn("Confirm completion").click();
  await ready();
  await expect(row).toContainText("Completed");
  await btn("Switch to creator").click();
  await expect(
    page.getByRole("heading", { name: "Explore campaigns" }),
  ).toBeVisible();
  await expect(page).toHaveURL("/");
  if (page.viewportSize()!.width < 981) {
    await btn("Open navigation").click();
    await page.getByRole("menuitem", { name: /My videos/ }).click();
  } else {
    await page.getByRole("link", { name: /My videos/ }).click();
  }
  await page.getByRole("link", { name: "Rejected", exact: true }).click();
  await expect(page).toHaveURL("/?view=videos&filter=rejected");
  await row.click();
  await expect(dialog).toContainText("Missing the brew.");
});
test("Recover from a workspace error and show empty results", async ({
  page,
}) => {
  await page.route(
    "**/api/v1/campaigns",
    (route) =>
      route.fulfill({ status: 503, json: { message: "Temporary outage" } }),
    { times: 1 },
  );
  await page.goto("/?login=1");
  await page.getByRole("button", { name: "Try Creator demo" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Temporary outage",
  );
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByLabel("Search campaigns").fill("no-such-campaign");
  await expect(page.getByText("No open briefs found")).toBeVisible();
});

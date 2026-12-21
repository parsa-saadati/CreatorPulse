import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("Responsive workspace and accessibility", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const problems: string[] = [];
  async function capture(name: string) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: ".preview/" + info.project.name + "-" + name + ".png",
      animations: "disabled",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    for (const v of results.violations)
      problems.push(
        name +
          " " +
          v.id +
          " " +
          v.nodes
            .slice(0, 2)
            .map((n) => n.target.join(" ") + " " + n.failureSummary)
            .join(", "),
      );
  }
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/?login=1");
  await btn("Try Brand demo").waitFor();
  await capture("access");
  await btn("Try Brand demo").click();
  await page.locator(".spend-ring .recharts-surface").first().waitFor();
  await capture("brand");
  await page.locator(".video-row").first().click();
  await page.getByRole("dialog").waitFor();
  await capture("review");
  await btn("Close").click();
  await btn("Switch to creator").click();
  await page.locator(".brief").first().waitFor();
  await capture("creator");
  await btn("View brief").first().click();
  await btn("Submit video").click();
  await page.getByLabel("Reported views").fill("2500");
  await capture("submit");
  expect(errors).toEqual([]);
  expect(problems).toEqual([]);
});

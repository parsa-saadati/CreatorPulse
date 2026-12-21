import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("Persian workspace, calendar, dialog safety, 404 and language persistence", async ({
  page,
}, info) => {
  const dialogs: string[] = [];
  page.on("dialog", async (d) => {
    dialogs.push(d.message());
    await d.dismiss();
  });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const shot = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: ".preview/" + info.project.name + "-fa-" + name + ".png",
      animations: "disabled",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  };
  await page.goto("/?login=1");
  await btn("فارسی").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await shot("access");
  await btn("دموی برند").click();
  await page.locator(".spend-ring").waitFor();
  await shot("brand");
  if (info.project.name === "mobile") {
    const menu = btn("باز کردن منو");
    await menu.click();
    await expect(page.locator(".mobile-trigger svg")).toHaveCSS(
      "transform",
      "matrix(0, 1, -1, 0, 0, 0)",
    );
    await page.keyboard.press("Escape");
  }
  await btn("کمپین جدید").click();
  await page.getByLabel("عنوان کمپین").fill("کولهٔ سفر");
  await page.locator("#deadline").click();
  await expect(page.locator(".rdp-caption_label")).toHaveText(/[۰-۹]/);
  await page.locator(".rdp-button_next").click();
  await page.locator(".rdp-day_button").nth(5).click();
  await page.locator("#hours").click();
  await page.getByRole("option", { name: "۱۳", exact: true }).click();
  await shot("date");
  await btn("ثبت مهلت").click();
  await expect(page.locator("#deadline")).toContainText("۱۳:۰۰");
  await btn("بستن").click();
  await page.getByRole("alertdialog").waitFor();
  await shot("discard");
  await btn("ادامهٔ ویرایش").click();
  await expect(page.getByLabel("عنوان کمپین")).toHaveValue("کولهٔ سفر");
  await page.keyboard.press("Escape");
  await btn("حذف تغییرات").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await btn("ورود به پنل کریتور").click();
  await btn("مشاهدهٔ جزئیات").first().click();
  await btn("ارسال ویدیو").click();
  await page.locator("#platform").click();
  await page.getByRole("option", { name: "اینستاگرام" }).click();
  await page.getByLabel("بازدید اعلام‌شده").fill("۲۵۰۰");
  await expect(page.locator(".estimate strong")).toHaveText(/^\$/);
  await shot("apply");
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([]);
  await page.goto("/missing-404");
  await expect(page.getByRole("heading")).toContainText("صفحه پیدا نشد");
  await shot("404");
  await btn("English").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await page.getByRole("link", { name: "Back to CreatorPulse" }).click();
  await expect(
    page.getByRole("heading", { name: "Explore campaigns" }),
  ).toBeVisible();
  expect(dialogs).toEqual([]);
});

import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import type { Campaign, Submission } from "../src/lib/data";

for (const lang of ["en", "fa"]) {
  test(
    "Zero earnings, concurrent spend and recovery in " + lang,
    async ({ page: brand, browser, baseURL }, info) => {
      const fa = lang === "fa";
      const creator = await browser.newPage({
        baseURL,
        viewport: brand.viewportSize(),
        isMobile: info.project.use.isMobile,
        hasTouch: info.project.use.hasTouch,
      });
      const button = (page: Page, en: string, persian: string) =>
        page.getByRole("button", { name: fa ? persian : en, exact: true });
      const shoot = async (page: Page, name: string) => {
        await page.evaluate(() => document.fonts.ready);
        const modal = page.locator(".modal").last();
        expect(
          await modal.evaluate((el) =>
            [
              el,
              ...el.querySelectorAll(
                ".modal-body, .earnings, .budget-recovery",
              ),
            ].every((node) => node.scrollWidth <= node.clientWidth + 1),
          ),
        ).toBe(true);
        await page.screenshot({
          path:
            ".preview/p02-" +
            info.project.name +
            "-" +
            lang +
            "-" +
            name +
            ".png",
          animations: "disabled",
        });
      };
      const headers = { Origin: baseURL! };
      const title =
        (fa ? "کولهٔ سفر " : "Trail kit ") + Date.now().toString().slice(-5);
      const demoLink = "https://www.youtube.com/watch?v=cpDemoVid0X";
      try {
        for (const [page, role] of [
          [brand, "brand_admin"],
          [creator, "creator"],
        ] as const) {
          await page.addInitScript(
            (language) => localStorage.setItem("cp-lang", language),
            lang,
          );
          const account = await page.request.post("/api/v1/auth/register", {
            headers,
            data: {
              role,
              email: randomUUID() + "@example.org",
              password: randomUUID(),
              full_name: role === "creator" ? "Ari" : "Northline",
            },
          });
          expect(account.status()).toBe(201);
        }
        const campaigns = "/api/v1/campaigns";
        const draft = await brand.request.post(campaigns, {
          headers,
          data: {
            title,
            brief: fa
              ? "نصب کاور باران را در یک ویدیوی کوتاه نشان دهید."
              : "Show how to fit the rain cover.",
            budget_cap: "20.00",
            payout_model: "tiered_cpm",
            base_rate: "10.00",
            cpm_rate: "2.50",
            min_views_threshold: 1000,
            deadline: new Date(Date.now() + 604800000).toISOString(),
          },
        });
        expect(draft.ok()).toBe(true);
        const path = campaigns + "/" + (await draft.json()).id;
        const readCampaign = async (): Promise<Campaign> =>
          (await brand.request.get(path)).json();
        const submissions = async (): Promise<Submission[]> =>
          (await brand.request.get("/api/v1/submissions")).json();
        expect(
          (
            await brand.request.patch(path, {
              headers,
              data: { status: "active" },
            })
          ).ok(),
        ).toBe(true);
        await creator.goto("/?view=explore");
        const form = creator.getByRole("dialog");
        const apply = async () => {
          await creator
            .locator(".brief")
            .filter({ hasText: title })
            .getByRole("button")
            .click();
          await button(creator, "Submit video", "ارسال ویدیو").click();
          await creator.locator("#video_url").fill(demoLink);
          await creator.locator("#reported_views").fill(fa ? "۹۹۹" : "999");
        };
        const submit = button(creator, "Submit for review", "ارسال برای بررسی");
        await apply();
        await expect(form.locator(".earnings strong")).toHaveText("$0.00");
        await expect(form.locator(".shortfall")).toContainText(
          fa ? "۱ بازدید دیگر" : "1 more view needed",
        );
        await shoot(creator, "zero");
        await submit.click();
        await expect(creator.getByRole("alertdialog")).toBeVisible();
        await expect(
          button(creator, "Keep editing", "ادامهٔ ویرایش"),
        ).toBeFocused();
        await shoot(creator, "confirm-zero");
        await creator.keyboard.press("Escape");
        await expect(form.locator("#reported_views")).toBeFocused();
        await expect(form.locator("#video_url")).toHaveValue(demoLink);
        expect(await submissions()).toHaveLength(0);
        await submit.click();
        await button(creator, "Submit for $0.00", "ارسال بدون دستمزد").click();
        await expect(form).toHaveCount(0);
        await apply();
        await creator.locator("#reported_views").fill(fa ? "۱۰۰۰" : "1000");
        await expect(form.locator(".earnings strong")).toHaveText("$12.50");
        await creator.locator("#reported_views").fill(fa ? "۲۵۰۰" : "2500");
        await expect(form.locator(".earnings strong")).toHaveText("$16.25");
        await expect(form.locator(".earnings-line").last()).toContainText(
          "$6.25",
        );
        await expect(form.locator(".earnings")).toContainText(
          fa ? "رزرو نمی‌شود" : "does not reserve",
        );
        await shoot(creator, "estimate");
        await submit.click();
        await expect(form).toHaveCount(0);
        await brand.goto("/?view=reviews&filter=submitted");
        const rows = brand.locator(".video-row");
        await rows.last().click();
        const review = brand.getByRole("dialog");
        await button(brand, "Approve · $0.00", "تأیید · $0.00").click();
        await expect(review).toHaveCount(0);
        await rows.first().click();
        const approve = button(brand, "Approve · $16.25", "تأیید · $16.25");
        await expect(approve).toBeEnabled();

        // An independent approval spends the budget while the first review is open.
        const other = await creator.request.post(path + "/submissions", {
          headers,
          data: {
            video_url: demoLink + "B",
            platform: "youtube",
            reported_views: 2500,
          },
        });
        expect(other.status()).toBe(201);
        const endpoint =
          "/api/v1/submissions/" + (await other.json()).id + "/review";
        expect(
          (
            await brand.request.patch(endpoint, {
              headers,
              data: { status: "approved" },
            })
          ).status(),
        ).toBe(200);
        const response = brand.waitForResponse(
          (r) =>
            r.url().endsWith("/review") && r.request().method() === "PATCH",
        );
        await approve.click();
        expect((await response).status()).toBe(409);
        const warning = review.getByRole("alert");
        await expect(warning).toHaveCount(1);
        await expect(warning).toContainText("$12.50");
        await expect(warning).toContainText(
          fa ? "در صف بررسی" : "stays in review",
        );
        await expect(review.locator(".badge")).toHaveText(
          fa ? "در حال بررسی" : "In review",
        );
        const increase = button(brand, "Increase budget", "افزایش بودجه");
        await increase.scrollIntoViewIfNeeded();
        await shoot(brand, "conflict");
        const audit = await new AxeBuilder({ page: brand })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze();
        expect(
          audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        ).toEqual([]);
        await increase.click();
        const confirm = brand.getByRole("alertdialog");
        await expect(confirm).toContainText("$20.00");
        await expect(confirm).toContainText("$32.50");
        await shoot(brand, "increase");
        await button(brand, "Cancel", "انصراف").click();
        await expect(increase).toBeFocused();
        expect((await readCampaign()).budget_cap).toBe("20.00");
        await increase.click();
        await button(brand, "Confirm increase", "تأیید افزایش بودجه").click();
        await expect(approve).toBeEnabled();
        await expect(warning).toHaveCount(0);
        expect(await readCampaign()).toMatchObject({
          budget_cap: "32.50",
          spent_amount: "16.25",
        });
        expect(
          (await submissions()).filter((s) => s.status === "submitted"),
        ).toHaveLength(1);
        await approve.click();
        await expect(review).toHaveCount(0);
        expect((await readCampaign()).spent_amount).toBe("32.50");
        await brand.goto("/?view=payouts");
        await brand
          .locator(".payment-row")
          .filter({ hasText: "$0.00" })
          .click();
        await expect(review).toContainText(
          fa ? "تسویهٔ خودکار" : "Auto-settled",
        );
        await expect(button(brand, "Mark as paid", "ثبت پرداخت")).toHaveCount(
          0,
        );
        await button(brand, "Close", "بستن").click();
        await brand.locator(".payment-row").first().click();
        await expect(review.locator(".settlement-note")).toContainText(
          fa ? "از بودجه کم شده" : "Already counted",
        );
        await shoot(brand, "pending");
        await button(brand, "Mark as paid", "ثبت پرداخت").click();
        await button(brand, "Confirm payment", "تأیید پرداخت").click();
        await expect(review).toHaveCount(0);
        expect((await readCampaign()).spent_amount).toBe("32.50");
        await creator.goto("/?view=earnings");
        await creator
          .locator(".payment-row")
          .filter({ hasText: "$16.25" })
          .first()
          .click();
        await expect(form.locator(".settlement-note")).toContainText(
          fa ? "فقط یک بار" : "counted once",
        );
        await expect(form.locator(".earnings-line").last()).toContainText(
          "$6.25",
        );
        await shoot(creator, "paid");
      } finally {
        await creator.close();
      }
    },
  );
}

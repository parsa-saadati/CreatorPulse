import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const script = [
  [
    "Follow a video from a campaign brief to a recorded payment.",
    "مسیر یک ویدیو را از تعریف کمپین تا ثبت پرداخت ببینید.",
  ],
  [
    "A brand can track its budget and review incoming work in one place.",
    "برند بودجه و ویدیوهای در انتظار بررسی را یک‌جا می‌بیند.",
  ],
  [
    "The brand describes the shots it needs and sets a deadline.",
    "برند نماهای موردنیاز و مهلت تحویل ویدیو را مشخص می‌کند.",
  ],
  [
    "This brief pays $10 plus $2.50 per thousand views, starting at 1,000 views.",
    "حدنصاب هزار بازدید است. دستمزد شامل ۱۰ دلار پایه و ۲٫۵۰ دلار برای هر هزار بازدید می‌شود.",
  ],
  [
    "The brand checks the terms and opens the campaign to creators.",
    "برند شرایط را مرور می‌کند و کمپین را برای کریتورها فعال می‌کند.",
  ],
  [
    "A creator finds the brief and checks the requirements.",
    "کریتور کمپین را پیدا می‌کند و شرایط ساخت ویدیو را می‌خواند.",
  ],
  [
    "At 999 views, the fee is zero. The creator can go back without losing the form.",
    "با ۹۹۹ بازدید دستمزد صفر است. کریتور می‌تواند بدون از دست دادن اطلاعات به فرم برگردد.",
  ],
  [
    "At 2,500 views, the estimate is $16.25. No funds are reserved yet.",
    "برآورد برای ۲٬۵۰۰ بازدید، ۱۶٫۲۵ دلار است. هنوز بودجه‌ای رزرو نشده است.",
  ],
  [
    "The creator sends a second take. Both videos now await review.",
    "کریتور برداشت دوم را هم می‌فرستد. هر دو ویدیو در صف بررسی قرار می‌گیرند.",
  ],
  [
    "The brand can approve a take, request changes or explain a rejection.",
    "برند می‌تواند ویدیو را تأیید کند، اصلاح بخواهد یا دلیل رد شدن را بنویسد.",
  ],
  [
    "One approval commits the last $16.25. The other take stays in review.",
    "یک تأیید، ۱۶٫۲۵ دلار باقی‌مانده را مصرف می‌کند. ویدیوی دیگر همچنان در صف است.",
  ],
  [
    "The brand can raise the budget. It still decides separately whether to approve.",
    "برند امکان افزایش بودجه را دارد. تأیید ویدیوی بعدی تصمیم جداگانه‌ای است.",
  ],
  [
    "The brand records an external payment. The app does not move money.",
    "برند پرداخت بیرونی را ثبت می‌کند. پولی در برنامه جابه‌جا نمی‌شود.",
  ],
  [
    "The creator sees the same $16.25 and the calculation behind it.",
    "کریتور همان ۱۶٫۲۵ دلار و نحوهٔ محاسبهٔ آن را در رسید می‌بیند.",
  ],
  [
    "Try both roles in the demo. Explore the FastAPI and PostgreSQL test in Engineering.",
    "هر دو نقش را در دمو امتحان کنید. آزمون پایگاه داده را در بخش تصمیم‌های فنی ببینید.",
  ],
];
const out = resolve(".preview/tour");
mkdirSync(out, { recursive: true });
mkdirSync("public/tour", { recursive: true });
const clock = (s) =>
  "00:" +
  String(Math.floor(s / 60)).padStart(2, "0") +
  ":" +
  String(s % 60).padStart(2, "0") +
  ".000";
const br = await chromium.launch({
  channel: process.env.PW_CHANNEL || "chrome",
});
try {
  const p = await br.newPage({ viewport: { width: 1920, height: 120 } });
  writeFileSync(
    out + "/caption.html",
    `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:V;src:url(../../public/case/assets/vazirmatn.woff2)}@font-face{font-family:M;src:url(../../public/case/assets/manrope.woff2)}body{margin:0;height:120px;background:#082f2b;color:white;display:flex;align-items:center;gap:46px;padding:0 62px;font:650 34px M,V}strong{font:800 30px M;color:#ffaf75}span{flex:1;text-align:center;white-space:nowrap}i{width:91px;display:flex;gap:6px;align-items:center;justify-content:center}b{background:#a7e4cd;width:6px;border-radius:4px}</style><strong></strong><span></span><i><b style="height:16px"></b><b style="height:31px"></b><b style="height:44px"></b><b style="height:21px"></b></i>`,
  );
  await p.goto(pathToFileURL(out + "/caption.html").href);
  for (const [lang, index] of [
    ["en", 0],
    ["fa", 1],
  ]) {
    let vtt = "WEBVTT\n\n";
    for (const [i, pair] of script.entries()) {
      vtt +=
        clock(i * 5) +
        " --> " +
        clock((i + 1) * 5) +
        "\n" +
        pair[index] +
        "\n\n";
      await p.evaluate(
        async ({ i, text, lang }) => {
          const label = document.querySelector("span");
          label.dir = lang === "en" ? "ltr" : "rtl";
          label.textContent = text;
          document.querySelector("strong").textContent =
            String(i + 1).padStart(2, "0") + " / 15";
          label.style.fontSize = "34px";
          await document.fonts.ready;
          for (let size = 33; label.offsetWidth > 1500 && size >= 25; size--)
            label.style.fontSize = size + "px";
          if (document.body.scrollWidth > 1920) throw Error(text);
        },
        { i, text: pair[index], lang },
      );
      await p.screenshot({ path: out + "/" + lang + "-" + i + ".png" });
    }
    writeFileSync("public/tour/" + lang + ".vtt", vtt.trimEnd()+"\n");
  }
} finally {
  await br.close();
}

// Render a deterministic, silent walkthrough from the saved local run.
// Usage from frontend: node portfolio/film.mjs [--preview]
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const root = fileURLToPath(new URL("../../", import.meta.url));
const dir = join(root, "docs/concurrency-test");
const out = join(root, "frontend/.preview/concurrency-test");
const preview = process.argv.includes("--preview");
mkdirSync(out, { recursive: true });
const proof = JSON.parse(readFileSync(join(dir, "results.json"), "utf8"));
assert.equal(proof.receipts.length, 3);
for (const r of proof.receipts) {
  assert.equal(r.waitingPostgresSessions, 2);
  assert.equal(r.spentAfterPayment, "16.25");
  assert.equal(r.remaining, "0.00");
  assert.equal(r.payoutCount, 1);
  assert(r.repeatApprovalUnchanged && r.repeatPaymentUnchanged);
}
const captions = [
  [
    "Two creators submit videos. Only one fee fits the remaining budget.",
    "دو کریتور ویدیو می‌فرستند. بودجه فقط برای تأیید یکی کافی است.",
  ],
  [
    "Each video would earn $16.25. The campaign has exactly $16.25 left.",
    "دستمزد هر ویدیو ۱۶٫۲۵ دلار است. همین‌قدر از بودجه مانده است.",
  ],
  [
    "At 999 views, the creator must confirm they’ll earn nothing.",
    "با ۹۹۹ بازدید، کریتور باید ارسال بدون دستمزد را تأیید کند.",
  ],
  [
    "At 1,000 views, the base fee and the full view rate both apply.",
    "در ۱٬۰۰۰ بازدید، مبلغ پایه و سهم کل بازدیدها محاسبه می‌شوند.",
  ],
  [
    "At 2,500 views, the estimate reaches $16.25. No funds are reserved yet.",
    "در ۲٬۵۰۰ بازدید، برآورد ۱۶٫۲۵ دلار است. هنوز بودجه‌ای رزرو نشده است.",
  ],
  [
    "The brand sees the same balance in two tabs and clicks both approvals.",
    "برند در دو تب ماندهٔ یکسانی می‌بیند و هر دو درخواست تأیید را می‌فرستد.",
  ],
  [
    "The test holds a campaign lock until both database sessions are waiting.",
    "آزمون قفل کمپین را تا رسیدن هر دو درخواست نگه می‌دارد.",
  ],
  [
    "One approval commits the fee. The next request sees a zero balance.",
    "یک تأیید هزینه را ثبت می‌کند. درخواست بعدی ماندهٔ صفر را می‌بیند.",
  ],
  [
    "The other video stays in review. Raising the cap needs a separate decision.",
    "ویدیوی دیگر در صف می‌ماند. افزایش بودجه به تصمیم جداگانهٔ برند نیاز دارد.",
  ],
  [
    "The brand records an external payment against the existing payout.",
    "برند پرداخت خارج از سامانه را برای همان تعهد ثبت می‌کند.",
  ],
  [
    "Retrying approval and payment leaves the original amount unchanged.",
    "تکرار تأیید و ثبت پرداخت، مبلغ اولیه را تغییر نمی‌دهد.",
  ],
  [
    "Three local runs. Each produced one payout and no overspend.",
    "در هر سه اجرای محلی، فقط یک تعهد ثبت شد و هزینه از بودجه فراتر نرفت.",
  ],
];
const stamp = (s) =>
  "00:" +
  String(Math.floor(s / 60)).padStart(2, "0") +
  ":" +
  String(s % 60).padStart(2, "0") +
  ".000";
for (const [idx, lang] of ["en", "fa"].entries())
  writeFileSync(
    join(dir, lang + ".vtt"),
    "WEBVTT\n\n" +
      captions
        .map(
          (c, i) => stamp(i * 5) + " --> " + stamp(i * 5 + 5) + "\n" + c[idx],
        )
        .join("\n\n") +
      "\n",
  );
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL ?? "chrome",
});
const fps = 24;
let encoder;
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1224 },
  });
  await page.goto(pathToFileURL(join(root, "docs/p03/index.html")).href);
  const sources = {};
  for (const name of [
    "coast",
    "estimate-999",
    "estimate-1000",
    "estimate-2500",
    "review",
    "conflict",
    "paid",
  ]) {
    const type = name === "coast" ? "webp" : "png";
    sources[name] =
      "data:image/" +
      type +
      ";base64," +
      readFileSync(
        join(root, "docs", name === "coast" ? "concurrency-test" : "p01", name + "." + type),
        "base64",
      );
  }
  await page.evaluate(
    async ({ proof, captions, sources }) => {
      const images = {};
      await Promise.all(
        Object.keys(sources).map(async (n) => {
          const image = new Image();
          image.src = sources[n];
          await image.decode();
          images[n] = image;
        }),
      );
      await Promise.all([
        document.fonts.load("800 60px Manrope"),
        document.fonts.load("600 38px Vazir", "فارسی"),
      ]);
      const canvas = document.createElement("canvas");
      canvas.width = 1920;
      canvas.height = 1224;
      const g = canvas.getContext("2d", { alpha: false });
      const pine = "#09584f",
        dark = "#092f2e",
        ink = "#112f2d",
        mist = "#f1f7f4",
        orange = "#ff995e",
        mint = "#a7e4cd",
        muted = "#436562";
      const winner = proof.receipts[0].videos.find((v) => v.http === 200).take;
      const loser = proof.receipts[0].videos.find((v) => v.http === 409).take;
      function box(x, y, w, h, r, color) {
        g.fillStyle = color;
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        g.fill();
      }
      function str(
        text,
        x,
        y,
        size,
        color = ink,
        weight = 700,
        align = "left",
        limit = 1720,
        fa = false,
      ) {
        g.font = weight + " " + size + "px " + (fa ? "Vazir" : "Manrope");
        g.textAlign = align;
        g.direction = fa ? "rtl" : "ltr";
        g.fillStyle = color;
        if (g.measureText(text).width > limit)
          g.font =
            weight +
            " " +
            Math.floor((size * limit) / g.measureText(text).width) +
            "px " +
            (fa ? "Vazir" : "Manrope");
        g.fillText(text, x, y);
        g.direction = "ltr";
      }
      const clamp = (v) => Math.min(1, Math.max(0, v)),
        ease = (v) => 1 - (1 - clamp(v)) ** 3;
      function line(x, y, u, v, col, width = 3) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(u, v);
        g.strokeStyle = col;
        g.lineWidth = width;
        g.stroke();
      }
      function mark(x, y, light) {
        box(x, y, 55, 55, 15, light ? pine : "#176358");
        [10, 26, 38, 19].forEach((h, i) =>
          box(x + 9 + 8 * i, y + 27 - h / 2, 4.7, h, 3, "white"),
        );
        box(x + 42, y + 24, 6, 6, 3, orange);
      }
      function shot(key, x, y, w, h) {
        const im = images[key];
        const scale = Math.min(w / im.width, h / im.height);
        const a = im.width * scale,
          b = im.height * scale;
        g.save();
        g.translate(x + (w - a) / 2, y + (h - b) / 2);
        g.shadowColor = "#02292426";
        g.shadowBlur = 42;
        g.shadowOffsetY = 16;
        box(0, 0, a, b, 22, "white");
        g.shadowBlur = 0;
        g.shadowOffsetY = 0;
        g.beginPath();
        g.roundRect(0, 0, a, b, 22);
        g.clip();
        g.drawImage(im, 0, 0, a, b);
        g.restore();
      }
      function tag(t, x, y, col = orange) {
        box(x, y - 23, 20, 20, 6, col);
        str(t, x + 36, y, 29, col, 700);
      }
      function cards(t) {
        for (const [i, take] of ["A", "B"].entries()) {
          const y = 246 + i * 233;
          const p = ease((t - 0.18 * i) / 0.65);
          g.save();
          g.globalAlpha = p;
          g.translate(0, 30 * (1 - p));
          box(1015, y, 785, 188, 23, "#15544d");
          box(1050, y + 34, 114, 118, 18, "#b2ddca");
          g.beginPath();
          g.moveTo(1091, y + 67);
          g.lineTo(1136, y + 93);
          g.lineTo(1091, y + 120);
          g.closePath();
          g.fillStyle = pine;
          g.fill();
          str("Take " + take, 1200, y + 83, 42, "white", 800);
          str("2,500 views", 1200, y + 132, 28, mint);
          str("$16.25", 1750, y + 111, 54, "#fff", "800", "right");
          g.restore();
        }
      }
      function scene(i, t) {
        const light = [2, 3, 4, 5, 8, 9].includes(i);
        const color = light ? ink : "white",
          quiet = light ? muted : mint;
        box(0, 0, 1920, 936, 0, light ? mist : dark);
        if (i === 0) {
          const img = images.coast;
          g.drawImage(img, 1080, -38, 840, 1050);
          const fade = g.createLinearGradient(1050, 0, 1210, 0);
          fade.addColorStop(0, dark);
          fade.addColorStop(1, "#092f2e00");
          box(1050, 0, 165, 936, 0, fade);
        } else if (light) {
          box(1000, 0, 920, 936, 0, "#dbece4");
        }
        mark(92, 62, light);
        str("CreatorPulse", 162, 103, 39, color, 800);
        const stage =
          i < 2
            ? "Local prototype"
            : i < 5
              ? "Creator workspace"
              : i === 5
                ? "Brand workspace"
                : i < 8
                  ? "Concurrency test"
                  : i === 8
                    ? "Brand workspace"
                    : i === 9
                      ? "Creator receipt"
                      : "Test evidence";
        str(stage, 92, 181, 31, quiet, 650);
        const enter = 1 - ease(t / 0.55);
        g.save();
        g.translate(0, enter * 22);
        if (i === 0) {
          str("Two videos.", 88, 426, 132, "white", 800);
          str("One payout.", 88, 575, 132, "white", 800);
          tag("Trail kit campaign", 98, 738);
          str(
            "Synthetic data  /  Real approval requests",
            98,
            807,
            35,
            mint,
            600,
          );
        } else if (i === 1) {
          str("Available budget", 90, 344, 60, "white", 750);
          str("$16.25", 84, 532, 166, mint, 800);
          str("Two fees would cost $32.50", 94, 667, 42, "white", 650);
          cards(t);
        } else if (i >= 2 && i <= 4) {
          const j = i - 2;
          const views = ["999", "1,000", "2,500"][j];
          const amount = proof.receipts[0].estimates[views.replace(",", "")];
          shot(
            ["estimate-999", "estimate-1000", "estimate-2500"][j],
            1050,
            36,
            820,
            860,
          );
          str(views + " views", 89, 345, 88, ink, 800);
          str("$" + amount, 86, 506, 137, j === 0 ? "#8e4c15" : pine, 800);
          str(
            [
              "One view below the threshold",
              "$10.00 base + $2.50 for views",
              "$10.00 base + $6.25 for views",
            ][j],
            94,
            604,
            40,
            muted,
            650,
          );
          line(100, 735, 876, 735, "#c6d9d4", 9);
          const step = Math.max(0, j - 1) + (j ? ease(t / 1.1) : 0);
          line(100, 735, 100 + 388 * step, 735, pine, 9);
          [0, 1, 2].forEach((k) =>
            box(
              89 + 388 * k,
              724,
              22,
              22,
              11,
              k <= step ? (j ? pine : "#b56b2a") : "#afcac1",
            ),
          );
          str("999", 100, 806, 27, muted, 700, "center");
          str("1,000 minimum", 488, 806, 27, muted, 700, "center");
          str("2,500", 876, 806, 27, muted, 700, "center");
        } else if (i === 5) {
          shot("review", 1050, 36, 820, 860);
          str("Two tabs.", 90, 339, 94, ink, 800);
          str("One balance.", 90, 454, 94, ink, 800);
          for (let j = 0; j < 2; j++) {
            const y = 552 + j * 120;
            box(94, y, 760, 94, 16, pine);
            str("Tab " + ["A", "B"][j], 128, y + 60, 35, "white", 700);
            str("Approve   ·   $16.25", 814, y + 60, 35, "white", 700, "right");
            if (t > 2.2 && t < 3.25) {
              const p = (t - 2.2) / 1.05;
              g.globalAlpha = 1 - p;
              box(
                490 - 60 * p,
                y + 44 - 60 * p,
                120 * p,
                120 * p,
                60 * p,
                mint,
              );
              g.globalAlpha = 1;
            }
          }
        } else if (i === 6 || i === 7) {
          const held = i === 6;
          str(
            held ? "Both requests reach the lock." : "Only one fee fits.",
            91,
            317,
            76,
            "white",
            800,
          );
          for (const [j, take] of [winner, loser].entries()) {
            const y = 434 + j * 174;
            box(94, y, 320, 124, 21, "#17534e");
            str("Take " + take, 254, y + 77, 46, "white", 800, "center");
            line(414, y + 62, 824, y + 62, "#50877c", 3);
            const progress = held ? ease((t - j * 0.35) / 2) : 1;
            box(419 + 370 * progress, y + 51, 22, 22, 11, orange);
            const resolved = !held && t > j * 1.35 + 0.3;
            box(
              830,
              y,
              965,
              124,
              20,
              resolved ? (j ? "#ffeddb" : "#c7eedf") : "#15544d",
            );
            str(
              resolved
                ? j
                  ? "409    Still in review"
                  : "200    Approved"
                : progress === 1
                  ? "Waiting for campaign row"
                  : "Request in flight",
              866,
              y + 77,
              42,
              resolved ? ink : "white",
              750,
            );
            if (resolved)
              str(
                j ? "$0.00 left" : "$16.25 committed",
                1750,
                y + 76,
                34,
                pine,
                750,
                "right",
              );
          }
          str(
            held
              ? "PostgreSQL   /   SELECT … FOR UPDATE"
              : "Run 01   /   Approval order can vary",
            94,
            837,
            30,
            mint,
            650,
          );
        } else if (i === 8) {
          shot("conflict", 1050, 34, 820, 868);
          str("Take " + loser + " stays", 92, 355, 93, ink, 800);
          str("in review.", 92, 471, 93, ink, 800);
          str("Shortfall", 95, 619, 38, muted);
          str("$16.25", 94, 731, 85, pine, 800);
          str("Increase the cap, then review again.", 95, 823, 34, muted);
        } else if (i === 9) {
          shot("paid", 1060, 92, 797, 765);
          str("A payment", 90, 330, 89, ink, 800);
          str("on record.", 90, 441, 89, ink, 800);
          str("Pending", 95, 594, 38, muted);
          str("Paid", 520, 594, 38, pine);
          line(273, 581, 468, 581, "#91b6ab", 5);
          box(266 + 192 * ease(t / 1.9), 570, 21, 21, 10, pine);
          str("$16.25", 92, 758, 116, pine, 800);
        } else if (i === 10) {
          str("What if we retry?", 92, 317, 82, "white", 800);
          for (let j = 0; j < 3; j++) {
            const y = 384 + j * 145;
            g.globalAlpha = ease((t - j * 0.87) / 0.48);
            line(94, y, 1816, y, "#34665e", 2);
            str(
              [
                "First approval",
                "Same approval again",
                "Same payment recorded again",
              ][j],
              96,
              y + 86,
              43,
              "white",
              650,
            );
            str("1 payout", 1330, y + 86, 38, mint, 700, "right");
            str("$16.25", 1810, y + 86, 55, "white", 800, "right");
            g.globalAlpha = 1;
          }
        } else {
          str("Three independent runs", 92, 318, 80, "white", 800);
          const xs = [96, 335, 665, 1010, 1430];
          ["Run", "Waiting", "Payouts", "Spent", "Remaining"].forEach((s, j) =>
            str(s, xs[j], 429, 32, mint, 700),
          );
          proof.receipts.forEach((r, j) => {
            const y = 468 + j * 99;
            line(94, y, 1816, y, "#34665e", 2);
            g.globalAlpha = ease((t - j * 0.18) / 0.5);
            [
              "0" + r.run,
              r.waitingPostgresSessions,
              r.payoutCount,
              "$" + r.spentAfterPayment,
              "$" + r.remaining,
            ].forEach((s, k) =>
              str(String(s), xs[k], y + 66, 43, "white", 750),
            );
            g.globalAlpha = 1;
          });
          tag("Test source    /    frontend/portfolio/run.mjs", 96, 858);
        }
        g.restore();
      }
      window.frame = (frame, fps) => {
        const time = frame / fps,
          i = Math.floor(time / 5),
          t = time - i * 5;
        scene(i, t);
        for (let j = 0; j < 2; j++) {
          const y = 936 + j * 144;
          box(0, y, 1920, 144, 0, "#061f1e");
          box(0, y, (1920 * time) / 60, 5, 0, orange);
          str(
            captions[i][j],
            960,
            y + 90,
            j ? 43 : 38,
            "white",
            600,
            "center",
            1730,
            j === 1,
          );
        }
        return canvas.toDataURL("image/jpeg", 0.96).split(",")[1];
      };
    },
    { proof, captions, sources },
  );
  if (preview) {
    for (let i = 0; i < 12; i++) {
      writeFileSync(
        join(out, "frame-" + String(i).padStart(2, "0") + ".jpg"),
        Buffer.from(
          await page.evaluate((t) => window.frame(t, 1), i * 5 + 4),
          "base64",
        ),
      );
    }
  } else {
    const encode = [
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-threads",
      "4",
      "-crf",
      "17",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
    ];
    encoder = spawn(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "image2pipe",
        "-framerate",
        String(fps),
        "-vcodec",
        "mjpeg",
        "-i",
        "pipe:0",
        "-filter_complex",
        "[0:v]split=3[en][base][fa];[en]crop=1920:1080:0:0[v1];[base]crop=1920:936:0:0[top];[fa]crop=1920:144:0:1080[bottom];[top][bottom]vstack[v2]",
        "-map",
        "[v1]",
        ...encode,
        join(dir, "CreatorPulse.mp4"),
        "-map",
        "[v2]",
        ...encode,
        join(dir, "CreatorPulse-fa.mp4"),
      ],
      { windowsHide: true, stdio: ["pipe", "ignore", "inherit"] },
    );
    const done = once(encoder, "close");
    for (let f = 0; f < 60 * fps; f++) {
      if (f % (fps * 5) === 0)
        console.log("Rendering scene", f / (fps * 5) + 1);
      const jpeg = Buffer.from(
        await page.evaluate(([n, fps]) => window.frame(n, fps), [f, fps]),
        "base64",
      );
      if (!encoder.stdin.write(jpeg)) await once(encoder.stdin, "drain");
    }
    encoder.stdin.end();
    assert.equal((await done)[0], 0);
  }
} finally {
  if (encoder && encoder.exitCode === null) encoder.kill();
  await browser.close();
}

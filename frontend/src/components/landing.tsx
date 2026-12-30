import Link from "next/link";
import Image from "next/image";
import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import {
  ArrowRight,
  Play,
  ArrowUpRight,
  X,
  Clapperboard,
  CheckCircle2,
} from "lucide-react";
import { LanguageSwitch, useLocale } from "@/lib/locale";
import { estimate, money } from "@/lib/data";
import coast from "@/assets/coast.webp";
import { Logo } from "./ui";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const terms = {
  base_rate: "10.00",
  cpm_rate: "2.50",
  payout_model: "tiered_cpm",
  min_views_threshold: 1000,
} as const;

export default function Landing() {
  const { fa, t, count } = useLocale();
  const [views, setViews] = useState(2500);
  const fee = estimate(terms, views);
  const caseStudy = base + "/case/index.html" + (fa ? "?lang=fa" : "");
  const film = base + "/tour/" + (fa ? "fa" : "en");
  const tour = fa ? "تور محصول" : "Product tour";
  return (
    <div className="front">
      <header className="front-width">
        <Logo />
        <nav aria-label={fa ? "معرفی محصول" : "Product"}>
          <a href="#fees">{fa ? "محاسبهٔ دستمزد" : "How it works"}</a>
          <a href={caseStudy}>
            {fa ? "تصمیم‌های فنی" : "Engineering"}
            <ArrowUpRight />
          </a>
        </nav>
        <div>
          <LanguageSwitch />
          {process.env.NEXT_PUBLIC_STATIC !== "1" ? (
            <Link className="signin-link" href="/?login=1">
              {t("Sign in")}
            </Link>
          ) : (
            <a
              className="signin-link"
              href="https://creatorpulse-ten.vercel.app/"
            >
              {fa ? "نسخهٔ فول‌استک" : "Full-stack app"}
            </a>
          )}
        </div>
      </header>
      <main id="main">
        <section className="front-width hero">
          <div className="pitch">
            <h1>
              {fa ? "کمپین ویدیویی،" : "Video campaigns,"}
              <br />
              {fa ? "از ایده تا دستمزد." : "from brief to payout."}
            </h1>
            <p>
              {fa
                ? "برند بودجه و شرایط کمپین را تعیین می‌کند. کریتور پیش از ارسال، دستمزدش را می‌بیند. هر دو می‌توانند از بررسی ویدیو تا ثبت پرداخت را دنبال کنند."
                : "Set a budget, review creator videos and track every fee. Creators can see what they’ll earn before submitting a single link."}
            </p>
            <div className="front-actions">
              <Link href="/demo/" className="btn">
                {fa ? "ورود به دموی برند" : "Try the live demo"}
                <ArrowRight />
              </Link>
              <Dialog.Root>
                <Dialog.Trigger className="btn secondary">
                  <Play fill="currentColor" />
                  {tour}
                  <span dir="ltr">1:15</span>
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="tour-shade" />
                  <Dialog.Content
                    className="tour-screen"
                    aria-describedby={undefined}
                  >
                    <div>
                      <Dialog.Title>{tour}</Dialog.Title>
                      <Dialog.Close aria-label={t("Close")}>
                        <X />
                      </Dialog.Close>
                    </div>
                    <video
                      aria-label={tour}
                      src={film + ".mp4"}
                      controls
                      autoPlay
                      playsInline
                      dir="ltr"
                    >
                      <track
                        kind="captions"
                        label={fa ? "فارسی" : "English"}
                        srcLang={fa ? "fa" : "en"}
                        src={film + ".vtt"}
                      />
                    </video>
                    <a href={film + ".vtt"}>
                      {fa ? "متن ویدیو" : "Read transcript"}
                    </a>
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
            </div>
            <div className="try-line">
              {process.env.NEXT_PUBLIC_LIVE_DEMO === "1"
                ? fa
                  ? "دموی اختصاصی با دادهٔ آزمایشی روی سرور، بدون ثبت‌نام."
                  : "Private demo with sample data on the server. No sign-up required."
                : fa
                  ? "دموی مرورگری با دادهٔ نمونه، بدون ثبت‌نام."
                  : "Browser demo with sample data. No sign-up required."}{" "}
              <Link href="/demo/?role=creator">
                {fa ? "شروع در نقش کریتور" : "Start as a creator"}
              </Link>
            </div>
          </div>
          <figure className="still">
            <Image
              src={coast}
              alt={t("A filmmaker recording the coastline at sunset")}
              fill
              priority
              unoptimized
            />
            <figcaption>
              <div>
                <Clapperboard />
                <span>Trail kit</span>
              </div>
              <bdi>
                {count(views)} {fa ? "بازدید" : "views"}
              </bdi>
            </figcaption>
            <div className="shot-receipt">
              <span>
                <CheckCircle2 /> {fa ? "برآورد دستمزد" : "Estimated fee"}
              </span>
              <strong dir="ltr">{money(fee)}</strong>
            </div>
          </figure>
        </section>
        <section className="fees" id="fees">
          <div className="front-width">
            <div>
              <h2>
                {fa
                  ? "یک بازدید چه فرقی می‌کند؟"
                  : "What changes at 1,000 views?"}
              </h2>
              <p>
                {fa
                  ? "در کمپین Trail kit، از هزار بازدید به بعد، کل بازدیدها در دستمزد حساب می‌شوند. یک عدد انتخاب کن تا نتیجه را ببینی."
                  : "Trail kit pays a base fee plus a rate on all views once a video reaches the minimum. Pick a view count to see the difference."}
              </p>
              <div
                className="view-switch"
                role="group"
                aria-label={t("Reported views")}
              >
                {[999, 1000, 2500].map((n) => (
                  <button
                    key={n}
                    aria-pressed={views === n}
                    onClick={() => setViews(n)}
                  >
                    {count(n)} {fa ? "بازدید" : "views"}
                  </button>
                ))}
              </div>
            </div>
            <div className="calculation" aria-live="polite">
              <div>
                {fa ? "مبلغ پایه" : "Base fee"}
                <bdi dir="ltr">{money(fee ? 1000n : 0n)}</bdi>
              </div>
              <div>
                {fa ? "سهم بازدیدها" : "View fee"}
                <bdi dir="ltr">{money(fee ? fee - 1000n : 0n)}</bdi>
              </div>
              <div>
                <strong>{fa ? "دستمزد تخمینی" : "Estimated earnings"}</strong>
                <strong dir="ltr">{money(fee)}</strong>
              </div>
              <p>
                {!fee
                  ? fa
                    ? "زیر حدنصاب است. ارسال بدون دستمزد نیاز به تأیید دارد."
                    : "Below the minimum. Submitting for $0 requires confirmation."
                  : fa
                    ? "تا تأیید برند، بودجه‌ای رزرو نمی‌شود."
                    : "Funds are committed only when the brand approves."}
              </p>
            </div>
          </div>
        </section>
        <section className="front-width deep">
          <div>
            <h2>
              {fa
                ? "دو ویدیو، بودجهٔ یک تأیید"
                : "Two videos. One remaining fee."}
            </h2>
            <p>
              {fa
                ? "اگر دو درخواست تأیید هم‌زمان برسند، تکلیف ویدیوی دوم چیست؟ تصمیم محصول و نتیجهٔ آزمون واقعی با PostgreSQL را ببین."
                : "What happens when two approvals arrive at once? Follow the product decision through the interface, database transaction and browser tests."}
            </p>
          </div>
          <a className="btn secondary" href={caseStudy}>
            {fa ? "مطالعهٔ موردی" : "Explore engineering decisions"}
            <ArrowUpRight />
          </a>
        </section>
      </main>
      <footer className="front-width">
        <Logo />
        <span>
          {fa
            ? "نمونه‌کار تعاملی با دادهٔ آزمایشی و بدون انتقال وجه"
            : "Interactive portfolio · Simulated views and payments"}
        </span>
      </footer>
    </div>
  );
}

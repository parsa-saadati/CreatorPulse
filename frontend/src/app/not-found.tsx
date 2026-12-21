"use client";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LanguageSwitch, useLocale } from "@/lib/locale";
import { Logo } from "@/components/ui";
export default function NotFound() {
  const { fa } = useLocale();
  return (
    <main className="lost">
      <header className="spread">
        <Logo />
        <LanguageSwitch />
      </header>
      <section>
        <div className="lost-number" aria-hidden="true">
          4
          <svg viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="48" fill="var(--soft)" />
            <path
              d="M13 52h14l9-22 13 45 12-55 10 32h10"
              stroke="var(--pine)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <circle cx="87" cy="52" r="5" fill="var(--ember)" />
          </svg>
          4
        </div>
        <h1>{fa ? "صفحه پیدا نشد" : "Page not found"}</h1>
        <p>
          {fa
            ? "ممکن است نشانی اشتباه باشد یا صفحه جابه‌جا شده باشد."
            : "The link may be incorrect or the page may have moved."}
        </p>
        <Link className="btn" href="/">
          {fa ? "بازگشت به صفحهٔ اصلی" : "Back to CreatorPulse"}
          <ArrowRight />
        </Link>
      </section>
    </main>
  );
}

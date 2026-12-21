"use client";

import { useLocale, LanguageSwitch } from "@/lib/locale";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Logo } from "@/components/ui";

type Status = "Checking" | "Connected" | "Unavailable";

export default function Home() {
  const { t } = useLocale();
  const [api, setApi] = useState<Status>("Checking");
  const [db, setDb] = useState<Status>("Checking");

  async function check() {
    setApi("Checking");
    setDb("Checking");
    try {
      const response = await fetch("/api/v1/health", {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      const data = await response.json();
      if (
        response.ok &&
        data.status === "ok" &&
        data.database === "connected"
      ) {
        setApi("Connected");
        setDb("Connected");
      } else if (response.status === 503 && data.database === "unavailable") {
        setApi("Connected");
        setDb("Unavailable");
      } else {
        throw new Error("Unexpected readiness response");
      }
    } catch {
      setApi("Unavailable");
      setDb("Unavailable");
    }
  }

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_STATIC !== "1") void check();
  }, []);

  if (process.env.NEXT_PUBLIC_STATIC === "1")
    return (
      <main className="lost">
        <Logo />
        <p>{t("This demo runs in your browser.")}</p>
        <Link className="btn" href="/">
          {t("Back to CreatorPulse")}
        </Link>
      </main>
    );
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-10">
        <div className="spread">
          <Logo />
          <LanguageSwitch />
        </div>
        <h1 className="my-7 text-3xl font-semibold tracking-tight">
          {t("System status")}
        </h1>
        <dl
          aria-live="polite"
          className="divide-y divide-slate-100 border-y border-slate-100 text-sm"
        >
          {Object.entries({
            "Web app": "Connected",
            FastAPI: api,
            PostgreSQL: db,
          }).map(([label, value]) => (
            <div
              key={t(label)}
              className="flex items-center justify-between py-4"
            >
              <dt>{label}</dt>
              <dd
                className={
                  value === "Connected"
                    ? "text-emerald-700"
                    : value === "Checking"
                      ? "text-slate-500"
                      : "text-red-700"
                }
              >
                {t(value)}
              </dd>
            </div>
          ))}
        </dl>
        <Button
          className="mt-7 w-full"
          busy={api === "Checking"}
          onClick={check}
        >
          {t("Check again")}
        </Button>
        <Link href="/" className="text-btn mt-4 w-full">
          {t("Back to CreatorPulse")}
        </Link>
      </section>
    </main>
  );
}

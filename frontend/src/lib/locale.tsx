"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { Languages } from "lucide-react";
import { money, type Terms } from "./data";
import translations from "./fa.json";

type Language = "en" | "fa";
const messages: Record<string, string> = translations;
const Locale = createContext<{
  lang: Language;
  change: (lang: Language) => void;
}>({ lang: "en", change: () => {} });
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Language>("en");
  function apply(next: Language) {
    document.documentElement.lang = next;
    document.documentElement.dir = next === "fa" ? "rtl" : "ltr";
    setLang(next);
  }
  useEffect(() => {
    try {
      apply(localStorage.getItem("cp-lang") === "fa" ? "fa" : "en");
    } catch {
      apply("en");
    }
  }, []);
  function change(next: Language) {
    apply(next);
    try {
      localStorage.setItem("cp-lang", next);
    } catch {
      /* Private browsing can disable storage. */
    }
  }
  return <Locale.Provider value={{ lang, change }}>{children}</Locale.Provider>;
}
function formatters(lang: Language) {
  const fa = lang === "fa",
    locale = fa ? "fa-IR" : "en-US";
  const t = (s: string) => (fa && Object.hasOwn(messages, s) ? messages[s] : s);
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const count = new Intl.NumberFormat(locale).format;
  const amount = (s: string) =>
    fa ? "\u2066" + money(s) + "\u2069" : money(s);
  return {
    minimum: (n: number) =>
      !n
        ? t("No minimum views")
        : fa
          ? "حداقل " + count(n) + " بازدید"
          : count(n) + " views minimum",
    fa,
    t,
    count,
    locale,
    dir: fa ? ("rtl" as const) : ("ltr" as const),
    date: (v: string) => fmt.format(new Date(v)),
    creatorName: (id: string) =>
      t("Creator") + " " + id.slice(0, 6).toUpperCase(),
    rate: (c: Terms) =>
      amount(c.base_rate) +
      (c.payout_model === "fixed"
        ? " " + t("fixed")
        : " + " + amount(c.cpm_rate) + " " + t("CPM")),
  };
}
const locales = { fa: formatters("fa"), en: formatters("en") };
export function useLocale() {
  return locales[useContext(Locale).lang];
}
export function LanguageSwitch() {
  const { lang, change } = useContext(Locale);
  const next = lang === "fa" ? "en" : "fa";
  const label = next === "fa" ? "فارسی" : "English";
  return (
    <button
      className="language"
      type="button"
      lang={next}
      aria-label={label}
      onClick={() => change(next)}
    >
      <Languages />
      <span>{label}</span>
    </button>
  );
}
export function digits(value: string) {
  return value
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
    .replace("٫", ".");
}

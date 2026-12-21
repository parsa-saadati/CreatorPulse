import { useLocale } from "@/lib/locale";
import { LoaderCircle, Inbox, RefreshCw } from "lucide-react";
import { labels } from "@/lib/data";
import type { ComponentPropsWithRef, ReactNode } from "react";
export function Logo() {
  return (
    <span className="logo" translate="no">
      <svg aria-hidden="true" viewBox="0 0 40 40">
        <rect width="40" height="40" rx="11" fill="var(--pine)" />
        <path
          d="M8 18v5m6-11v16m6-21v26m6-19v12"
          stroke="white"
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <circle cx="32" cy="20" r="2.3" fill="#ff9058" />
      </svg>
      CreatorPulse
    </span>
  );
}
export function Button({
  busy,
  children,
  className = "",
  disabled,
  ...props
}: ComponentPropsWithRef<"button"> & { busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={"btn " + className}
      disabled={busy || disabled}
      aria-busy={busy}
    >
      {busy ? <LoaderCircle className="spin" /> : null}
      {children}
    </button>
  );
}
export function Field({
  name,
  label,
  error,
  children,
  hint,
}: {
  name: string;
  label: string;
  error?: string;
  children: ReactNode;
  hint?: string;
}) {
  const { t } = useLocale();
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {children}
      {error ? (
        <span className="error" role="alert">
          {t(error)}
        </span>
      ) : hint ? (
        <small>{hint}</small>
      ) : null}
    </div>
  );
}
export function Badge({ value }: { value: string }) {
  const { t } = useLocale();
  return <span className={"badge " + value}>{t(labels[value] ?? value)}</span>;
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Inbox />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Problem({
  retry,
  detail,
}: {
  retry: () => void;
  detail: string;
}) {
  const { t } = useLocale();
  return (
    <div className="loading" role="alert">
      <h2>{t("Couldn’t load your workspace")}</h2>
      <p>{t(detail)}</p>
      <Button onClick={retry}>
        <RefreshCw />
        {t("Try again")}
      </Button>
    </div>
  );
}
export function Loading() {
  const { t } = useLocale();
  return (
    <div className="loading splash" role="status">
      <Logo />
      <span className="load-track" aria-hidden="true" />
      <span>{t("Loading…")}</span>
    </div>
  );
}

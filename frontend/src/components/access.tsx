import { useLocale, LanguageSwitch } from "@/lib/locale";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
  Building2,
  Video,
  ChevronRight,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button, Field, Logo } from "./ui";
import coast from "@/assets/coast.webp";

const credentials = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters.").max(1024),
  full_name: z.string().trim().min(1, "Enter your name.").max(120).optional(),
  role: z.enum(["brand_admin", "creator"]).optional(),
});
const roles = [
  {
    role: "brand_admin",
    title: "Brand",
    caption: "Run campaigns",
    icon: Building2,
  },
  { role: "creator", title: "Creator", caption: "Submit videos", icon: Video },
] as const;

type Props = {
  registerMode: boolean;
  submit: (path: string, body: unknown) => void;
  busy: boolean;
  error: string;
  reset: () => void;
};
export default function Access({
  registerMode,
  submit,
  busy,
  error,
  reset,
}: Props) {
  const { t } = useLocale();
  const [show, setShow] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(credentials) });
  const action = registerMode ? t("Create account") : t("Sign in");
  return (
    <main className="access" id="main">
      <div className="access-left">
        <div className="spread access-head">
          <Link href="/">
            <Logo />
          </Link>
          <LanguageSwitch />
        </div>
        <section className="access-center">
          <h1>{registerMode ? t("Create your account") : t("Welcome back")}</h1>
          <p>
            {registerMode
              ? t("Choose how you’ll use CreatorPulse.")
              : t("Sign in to your CreatorPulse workspace.")}
          </p>
          <form
            noValidate
            className="stack access-form"
            onSubmit={handleSubmit((data) =>
              submit(registerMode ? "register" : "login", data),
            )}
          >
            {registerMode ? (
              <>
                <fieldset className="two">
                  <legend className="sr-only">{t("Account type")}</legend>
                  {roles.map(({ role, title, icon: Icon }, i) => (
                    <label className="demo" key={role}>
                      <input
                        type="radio"
                        value={role}
                        defaultChecked={!i}
                        {...register("role")}
                      />
                      {t(title)}
                      <Icon />
                    </label>
                  ))}
                </fieldset>
                <Field
                  name="full_name"
                  label={t("Full name")}
                  error={errors.full_name?.message}
                >
                  <div className="input-icon">
                    <UserRound />
                    <input
                      id="full_name"
                      maxLength={120}
                      autoComplete="name"
                      placeholder={t("Alex Chen")}
                      {...register("full_name")}
                    />
                  </div>
                </Field>
              </>
            ) : null}
            <Field
              name="email"
              label={t("Email address")}
              error={errors.email?.message}
            >
              <div className="input-icon">
                <Mail />
                <input
                  id="email"
                  dir="ltr"
                  type="email"
                  spellCheck={false}
                  autoComplete="email"
                  placeholder="you@example.com"
                  {...register("email")}
                />
              </div>
            </Field>
            <Field
              name="password"
              label={t("Password")}
              error={errors.password?.message}
            >
              <div className="input-icon">
                <LockKeyhole />
                <input
                  id="password"
                  maxLength={1024}
                  autoComplete={
                    registerMode ? "new-password" : "current-password"
                  }
                  type={show ? "text" : "password"}
                  placeholder={
                    registerMode
                      ? t("At least 8 characters")
                      : t("Enter your password")
                  }
                  {...register("password")}
                />
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={show ? t("Hide password") : t("Show password")}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </Field>
            {error ? (
              <div role="alert" className="notice">
                {t(error)}
              </div>
            ) : null}
            <Button type="submit" busy={busy}>
              {action}
              <ArrowRight />
            </Button>
          </form>
          <div className="access-switch">
            {registerMode
              ? t("Already have an account?")
              : t("New to CreatorPulse?")}{" "}
            <Link
              onClick={reset}
              href={registerMode ? "/?login=1" : "/?register=1"}
            >
              {registerMode ? t("Sign in") : t("Create an account")}
            </Link>
          </div>
          {!registerMode ? (
            <>
              <div className="divider">{t("Or try a demo workspace")}</div>
              <div className="two">
                {roles.map(({ role, title, caption, icon: Icon }, i) => (
                  <button
                    key={role}
                    className="demo"
                    aria-label={t("Try " + title + " demo")}
                    disabled={busy}
                    onClick={() => submit("demo-login", { role })}
                  >
                    <span className={"tile " + (i ? "sunset" : "")}>
                      <Icon />
                    </span>
                    <span>
                      {t(title)}
                      <small>{t(caption)}</small>
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </section>
      </div>
      <aside className="poster">
        <Image
          src={coast}
          fill
          unoptimized
          priority
          alt={t("A filmmaker recording the coastline at sunset")}
        />
        <div aria-hidden className="poster-frame">
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="poster-copy">
          <h2>
            {t("From first take")}
            <br />
            {t("to final payout.")}
          </h2>
          <p>
            {t(
              "One place for brands and creators to manage campaigns, review videos and track earnings.",
            )}
          </p>
        </div>
      </aside>
    </main>
  );
}

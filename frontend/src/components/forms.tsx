import { useLocale, digits } from "@/lib/locale";
import { useEffect, useState } from "react";
import { Earnings, ConfirmAction } from "./earnings";
import { Choice, Deadline } from "./controls";
import { Art } from "./art";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Send } from "lucide-react";
import type { Actions } from "./editor";
import { Button, Field } from "./ui";
import { type Campaign, type Submission, estimate, cents } from "@/lib/data";

const amount = z
  .string()
  .trim()
  .regex(
    /^\d{1,14}(\.\d{1,2})?$/,
    "Enter an amount with up to two decimal places.",
  );
const views = z
  .string()
  .regex(/^\d+$/, "Enter a whole number of views.")
  .refine((v) => Number(v) <= 2147483647, "Use at most 2,147,483,647 views.");
function usd(input: string) {
  const [d, f = ""] = input.split(".");
  return d + "." + f.padEnd(2, "0");
}
function localDate(value: string) {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
const campaignSchema = z.object({
  title: z.string().trim().min(1, "Enter a campaign title.").max(180),
  brief: z.string().trim().min(1, "Describe the video you need.").max(20000),
  budget_cap: amount.refine((v) => Number(v) > 0, "Use a budget above zero."),
  deadline: z
    .string()
    .refine((v) => Number.isFinite(Date.parse(v)), "Choose a deadline."),
  payout_model: z.enum(["fixed", "tiered_cpm"]),
  base_rate: amount,
  cpm_rate: z.string(),
  min_views_threshold: views,
});
export function CampaignForm({
  campaign: c,
  locked,
  send,
  busy,
  dirty,
}: Actions & { campaign?: Campaign; locked: boolean }) {
  const { t, rate } = useLocale();
  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(campaignSchema),
    defaultValues: {
      title: c?.title ?? "",
      brief: c?.brief ?? "",
      budget_cap: c?.budget_cap ?? "",
      deadline: c ? localDate(c.deadline) : "",
      payout_model: c?.payout_model ?? "fixed",
      base_rate: c?.base_rate ?? "",
      cpm_rate: c?.cpm_rate ?? "0.00",
      min_views_threshold: String(c?.min_views_threshold ?? 0),
    },
  });
  useEffect(() => dirty(isDirty), [dirty, isDirty]);
  const fixed = watch("payout_model") === "fixed";
  return (
    <form
      noValidate
      autoComplete="off"
      className="stack"
      onSubmit={handleSubmit((values) => {
        if (!fixed && !amount.safeParse(values.cpm_rate).success) {
          setError(
            "cpm_rate",
            { message: t("Enter a rate with up to two decimal places.") },
            { shouldFocus: true },
          );
          return;
        }
        const budget_cap = usd(values.budget_cap);
        if (c && locked && cents(budget_cap) < cents(c.budget_cap)) {
          setError(
            "budget_cap",
            {
              message: t(
                "You can only increase the budget after the first submission.",
              ),
            },
            { shouldFocus: true },
          );
          return;
        }
        const deadline =
          c && values.deadline === localDate(c.deadline)
            ? c.deadline
            : new Date(values.deadline).toISOString();
        if (
          (!c || c.status === "active") &&
          Date.parse(deadline) <= Date.now()
        ) {
          setError(
            "deadline",
            { message: t("Choose a future date and time.") },
            { shouldFocus: true },
          );
          return;
        }
        const terms = locked
          ? {}
          : {
              payout_model: values.payout_model,
              base_rate: usd(values.base_rate),
              cpm_rate: fixed ? "0.00" : usd(values.cpm_rate.trim()),
              min_views_threshold: Number(values.min_views_threshold),
            };
        send({
          method: c ? "PATCH" : "POST",
          path: c ? "campaigns/" + c.id : "campaigns",
          body: {
            title: values.title,
            brief: values.brief,
            budget_cap,
            deadline,
            ...terms,
          },
          success: c ? t("Campaign updated") : t("Draft created"),
          showCampaign: true,
        });
      })}
    >
      <Field
        name="title"
        label={t("Campaign title")}
        error={errors.title?.message}
      >
        <input
          maxLength={180}
          id="title"
          placeholder={t("Summer launch…")}
          {...register("title")}
        />
      </Field>
      <Field
        name="brief"
        label={t("Creative brief")}
        error={errors.brief?.message}
      >
        <textarea
          maxLength={20000}
          id="brief"
          placeholder={t("Describe the video, key shots and guidelines…")}
          {...register("brief")}
        />
      </Field>
      <div className="two">
        <Field
          name="deadline"
          label={t("Deadline (local time)")}
          error={errors.deadline?.message}
        >
          <Controller
            name="deadline"
            control={control}
            render={({ field }) => <Deadline id="deadline" {...field} />}
          />
        </Field>
        <Field
          name="budget_cap"
          label={t("Total budget (USD)")}
          error={errors.budget_cap?.message}
        >
          <input
            id="budget_cap"
            inputMode="decimal"
            placeholder="500.00"
            {...register("budget_cap", { setValueAs: digits })}
          />
        </Field>
      </div>
      {locked && c ? (
        <div className="estimate">
          <b>{rate(c)}</b>
          <p>
            {t(
              "Rates and the view threshold are locked after the first submission.",
            )}
          </p>
        </div>
      ) : (
        <>
          <Field name="payout_model" label={t("Payment model")}>
            <Controller
              name="payout_model"
              control={control}
              render={({ field }) => (
                <Choice
                  id="payout_model"
                  {...field}
                  options={[
                    ["fixed", t("Fixed payment")],
                    ["tiered_cpm", t("Base rate + CPM")],
                  ]}
                />
              )}
            />
          </Field>
          <div className={fixed ? "" : "two"}>
            <Field
              name="base_rate"
              label={fixed ? t("Fixed payment (USD)") : t("Base rate (USD)")}
              error={errors.base_rate?.message}
            >
              <input
                id="base_rate"
                inputMode="decimal"
                placeholder="25.00"
                {...register("base_rate", { setValueAs: digits })}
              />
            </Field>
            {!fixed ? (
              <Field
                name="cpm_rate"
                label={t("CPM (USD)")}
                error={errors.cpm_rate?.message}
              >
                <input
                  id="cpm_rate"
                  inputMode="decimal"
                  {...register("cpm_rate", { setValueAs: digits })}
                />
              </Field>
            ) : null}
          </div>
          <Field
            name="min_views_threshold"
            label={t("Minimum views")}
            error={errors.min_views_threshold?.message}
            hint={t("Videos below this threshold earn $0.00.")}
          >
            <input
              id="min_views_threshold"
              inputMode="numeric"
              {...register("min_views_threshold", { setValueAs: digits })}
            />
          </Field>
        </>
      )}
      <Button type="submit" busy={busy}>
        {c ? t("Save changes") : t("Create draft")}
      </Button>
    </form>
  );
}
const hosts = {
  youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
  instagram: ["instagram.com", "www.instagram.com", "m.instagram.com"],
  tiktok: [
    "tiktok.com",
    "www.tiktok.com",
    "m.tiktok.com",
    "vm.tiktok.com",
    "vt.tiktok.com",
  ],
};
const upload = z
  .object({
    platform: z.enum(["youtube", "instagram", "tiktok"]),
    video_url: z.string().trim().max(2048),
    reported_views: views,
    notes: z.string().trim().max(4000),
  })
  .refine(
    (v) => {
      try {
        const url = new URL(v.video_url);
        return (
          /^https:\/\/[^\s\\]+$/.test(v.video_url) &&
          hosts[v.platform].includes(url.hostname) &&
          !url.username &&
          !url.password &&
          !url.port &&
          !!url.pathname.replaceAll("/", "")
        );
      } catch {
        return false;
      }
    },
    {
      message: "Paste an HTTPS video link from the selected platform.",
      path: ["video_url"],
    },
  );
export function VideoForm({
  sandbox,
  campaign: c,
  sub,
  send,
  busy,
  dirty,
}: Actions & { sandbox?: boolean; campaign: Campaign; sub?: Submission }) {
  const { fa, t, date } = useLocale();
  type Video = z.infer<typeof upload>;
  const [unpaid, setUnpaid] = useState<Video | null>(null);
  const {
    register,
    control,
    watch,
    setValue,
    setFocus,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(upload),
    defaultValues: {
      platform: sub?.platform ?? "youtube",
      video_url: sub?.video_url ?? "",
      reported_views: sub ? String(sub.reported_views) : "",
      notes: sub?.notes ?? "",
    },
  });
  useEffect(() => dirty(isDirty), [dirty, isDirty]);
  const value = digits(watch("reported_views"));
  const ok = views.safeParse(value).success;
  function submit(values: Video) {
    send({
      path: sub
        ? "submissions/" + sub.id + "/resubmit"
        : "campaigns/" + c.id + "/submissions",
      method: sub ? "PATCH" : "POST",
      body: {
        ...values,
        notes: values.notes || null,
        reported_views: Number(values.reported_views),
      },
      success: sub
        ? t("Revision sent for review")
        : t("Video submitted for review"),
    });
  }
  return (
    <form
      className="stack"
      autoComplete="off"
      noValidate
      onSubmit={handleSubmit((values) => {
        if (busy || unpaid) return;
        if (estimate(c, Number(values.reported_views)) === 0n)
          setUnpaid(values);
        else submit(values);
      })}
    >
      <div className="application">
        <Art title={c.title} />
        <div>
          <h2 dir="auto">{c.title}</h2>
          <small>
            {t("Due")} {date(c.deadline)}
          </small>
        </div>
      </div>
      <p dir="auto" className="brief-note">
        {c.brief}
      </p>
      {sandbox ? (
        <button
          type="button"
          className="text-btn"
          onClick={() => {
            const opts = { shouldDirty: true, shouldValidate: true };
            setValue("platform", "youtube", opts);
            setValue(
              "video_url",
              "https://www.youtube.com/watch?v=cpDemoVid07",
              opts,
            );
            setValue("reported_views", "2500", opts);
          }}
        >
          {fa
            ? "استفاده از ویدیوی نمونه با ۲٬۵۰۰ بازدید"
            : "Use sample video with 2,500 views"}
        </button>
      ) : null}
      {sub?.review_feedback ? (
        <p className="feedback">{sub.review_feedback}</p>
      ) : null}
      <div className="two">
        <Field name="platform" label={t("Platform")}>
          <Controller
            name="platform"
            control={control}
            render={({ field }) => (
              <Choice
                id="platform"
                {...field}
                options={[
                  ["youtube", t("YouTube")],
                  ["instagram", t("Instagram")],
                  ["tiktok", t("TikTok")],
                ]}
              />
            )}
          />
        </Field>
        <Field
          name="reported_views"
          label={t("Reported views")}
          error={errors.reported_views?.message}
        >
          <input
            inputMode="numeric"
            id="reported_views"
            aria-describedby="earnings"
            placeholder="2500"
            {...register("reported_views", { setValueAs: digits })}
          />
        </Field>
      </div>
      <Field
        name="video_url"
        label={t("Video URL")}
        error={errors.video_url?.message}
      >
        <input
          type="url"
          dir="ltr"
          maxLength={2048}
          id="video_url"
          placeholder="https://…"
          spellCheck={false}
          {...register("video_url")}
        />
      </Field>

      <Earnings
        kind="creator"
        terms={c}
        views={ok ? Number(value) : undefined}
      />
      <Field
        name="notes"
        label={t("Notes (optional)")}
        error={errors.notes?.message}
      >
        <textarea
          placeholder={t("Add context for the brand…")}
          maxLength={4000}
          id="notes"
          {...register("notes")}
        />
      </Field>
      <Button type="submit" busy={busy}>
        <Send />
        {sub ? t("Resubmit video") : t("Submit for review")}
      </Button>
      {unpaid && (
        <ConfirmAction
          title={t("Submit for $0.00?")}
          cancel={t("Keep editing")}
          action={t("Submit for $0.00")}
          close={() => setUnpaid(null)}
          restoreFocus={() => setFocus("reported_views")}
          confirm={() => submit(unpaid)}
        >
          {t(
            "At this view count, even an approved video earns nothing. You can edit the count now or submit without pay.",
          )}
        </ConfirmAction>
      )}
    </form>
  );
}

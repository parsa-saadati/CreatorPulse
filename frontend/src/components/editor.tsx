import { useLocale } from "@/lib/locale";
import * as Dialog from "@radix-ui/react-dialog";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Art } from "./art";
import { ConfirmAction, Earnings } from "./earnings";
import { useRef, useState } from "react";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  X,
  ArrowUpRight,
  Check,
  Send,
  Pause,
  Play,
  SquarePen,
  Video,
  Undo2,
} from "lucide-react";
import {
  type User,
  type Task,
  type Campaign,
  type Workspace,
  type Submission,
  type Payout,
  labels,
  demoLink,
  status,
  money,
  estimate,
  cents,
} from "@/lib/data";
import { change as simulate } from "@/lib/sandbox";
import { api, ApiError, message } from "@/lib/api";
import { Badge, Button, Field } from "./ui";
import { CampaignForm, VideoForm } from "./forms";

type Props = {
  sandbox?: boolean;
  user: User;
  task: Task;
  data: Workspace;
  open: (task: Task) => void;
  close: () => void;
  expire: () => void;
  refreshFailed: boolean;
  refresh: () => void;
};
type Change = {
  path: string;
  method?: "POST" | "PATCH";
  body?: unknown;
  success: string;
  review?: { id: string; status: Submission["status"] };
  showCampaign?: boolean;
  stayInReview?: boolean;
};
export type Actions = {
  send: (change: Change) => void;
  busy: boolean;
  open: Props["open"];
  dirty: (unsaved: boolean) => void;
};
const titles = {
  campaign: "Campaign brief",
  create: "New campaign",
  edit: "Edit campaign",
  review: "Video details",
  submit: "Submit video",
  revise: "Revise video",
  pay: "Payout details",
};
export default function Editor({
  sandbox,
  user,
  task,
  data,
  open,
  close,
  expire,
  refreshFailed,
  refresh,
}: Props) {
  const { t } = useLocale();
  const cache = useQueryClient();
  const key = ["workspace", user.id];
  const [unsaved, dirty] = useState(false);
  const [discard, setDiscard] = useState(false);
  const mutation = useMutation({
    mutationFn: async ({ path, method, body }: Change) =>
      sandbox
        ? simulate(path, method ?? "PATCH", body)
        : api<{ id: string }>(path, method ?? "PATCH", body),
    onMutate: async ({ review }) => {
      await cache.cancelQueries({ queryKey: key });
      const previous = cache.getQueryData<Workspace>(key);
      if (review && review.status !== "approved" && previous)
        cache.setQueryData(key, {
          ...previous,
          submissions: previous.submissions.map((s) =>
            s.id === review.id ? { ...s, status: review.status } : s,
          ),
        });
      return previous;
    },
    onError: (err, _, previous) => {
      if (previous) cache.setQueryData(key, previous);
      if (err instanceof ApiError && err.status === 401) {
        expire();
        return;
      }
      return cache.invalidateQueries({ queryKey: key });
    },
    onSuccess: async (result, change) => {
      if (!change.stayInReview) dirty(false);
      await cache.invalidateQueries({ queryKey: key });
      if (change.stayInReview) return;
      toast.success(t(change.success));
      if (change.showCampaign) open({ kind: "campaign", id: result.id });
      else close();
    },
  });
  const actions: Actions = {
    send: mutation.mutate,
    busy: mutation.isPending,
    open,
    dirty,
  };
  const id = "id" in task ? task.id : "";
  const payout =
    task.kind === "pay" ? data.payouts.find((p) => p.id === id) : undefined;
  const sub = data.submissions.find(
    (s) => s.id === (payout?.submission_id ?? id),
  );
  const campaign = data.campaigns.find(
    (c) => c.id === (sub?.campaign_id ?? id),
  );
  const brand = user.role === "brand_admin";
  const conflict =
    task.kind === "review" &&
    brand &&
    sub?.status === "submitted" &&
    mutation.error instanceof ApiError &&
    mutation.error.code === "insufficient_budget";
  const title =
    task.kind === "review" && brand ? t("Review video") : titles[task.kind];
  let content;
  if (task.kind === "create" || (task.kind === "edit" && campaign))
    content = (
      <CampaignForm
        {...actions}
        campaign={campaign}
        locked={data.submissions.some((s) => s.campaign_id === id)}
      />
    );
  else if (task.kind === "campaign" && campaign)
    content = (
      <Brief
        {...actions}
        campaign={campaign}
        brand={brand}
        items={data.submissions.filter((s) => s.campaign_id === id)}
      />
    );
  else if (task.kind === "review" && sub && campaign)
    content = (
      <Review
        {...actions}
        sub={sub}
        campaign={campaign}
        brand={brand}
        conflict={conflict}
        updatedBudget={mutation.isSuccess && !!mutation.variables.stayInReview}
        refreshFailed={refreshFailed}
        refresh={refresh}
        payout={data.payouts.find((p) => p.submission_id === id)}
      />
    );
  else if (
    (task.kind === "submit" || (task.kind === "revise" && sub)) &&
    campaign
  )
    content = (
      <VideoForm
        sandbox={
          sandbox || (user.is_demo && process.env.NEXT_PUBLIC_LIVE_DEMO === "1")
        }
        {...actions}
        campaign={campaign}
        sub={sub}
      />
    );
  else if (task.kind === "pay" && payout && sub && campaign)
    content = (
      <Payment
        {...actions}
        campaign={campaign}
        sub={sub}
        payout={payout}
        brand={brand}
      />
    );
  else
    content = (
      <p>
        {t(
          "This item is no longer available. Close this panel and refresh the workspace.",
        )}
      </p>
    );
  return (
    <Dialog.Root
      open
      onOpenChange={(value) => {
        if (!value && !actions.busy) {
          if (unsaved) setDiscard(true);
          else close();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="backdrop" />
        <Dialog.Content
          className="modal"
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            if (task.kind !== "campaign") toast.dismiss();
          }}
        >
          <div className="spread modal-head">
            <Dialog.Title>{t(title)}</Dialog.Title>
            <Dialog.Close
              disabled={actions.busy}
              className="icon-btn"
              aria-label={t("Close")}
            >
              <X />
            </Dialog.Close>
          </div>
          <div className="modal-body stack">
            {content}
            {mutation.error && !conflict ? (
              <div className="notice" role="alert">
                {t(message(mutation.error))}
              </div>
            ) : null}
          </div>
          <AlertDialog.Root open={discard} onOpenChange={setDiscard}>
            <AlertDialog.Portal>
              <AlertDialog.Overlay className="backdrop discard-backdrop" />
              <AlertDialog.Content className="modal discard stack">
                <AlertDialog.Title>
                  {t("Discard your changes?")}
                </AlertDialog.Title>
                <AlertDialog.Description>
                  {t("Your edits will be lost if you close this form.")}
                </AlertDialog.Description>
                <div className="two">
                  <AlertDialog.Cancel className="btn secondary">
                    {t("Keep editing")}
                  </AlertDialog.Cancel>
                  <AlertDialog.Action className="btn danger" onClick={close}>
                    {t("Discard changes")}
                  </AlertDialog.Action>
                </div>
              </AlertDialog.Content>
            </AlertDialog.Portal>
          </AlertDialog.Root>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function Brief({
  campaign: c,
  brand,
  items,
  send,
  open,
  busy,
}: Actions & { campaign: Campaign; brand: boolean; items: Submission[] }) {
  const { t, count, rate, locale } = useLocale();
  const closed = c.status === "completed";
  const active = status(c) === "active";
  const unfinished = items.some(
    (s) => s.status === "submitted" || s.status === "changes_requested",
  );
  const [confirming, setConfirming] = useState(false);
  function change(next: string) {
    send({
      path: "campaigns/" + c.id,
      body: { status: next },
      success:
        next === "active"
          ? "Campaign activated"
          : next === "paused"
            ? "Campaign paused"
            : "Campaign completed",
    });
  }
  return (
    <>
      <div className="stack">
        <Art title={c.title} large />
        <Badge value={status(c)} />
        <h2>{c.title}</h2>
        <p className="whitespace-pre-wrap">{c.brief}</p>
      </div>
      <dl className="facts">
        <div>
          <dt>{t("Rate")}</dt>
          <dd>{rate(c)}</dd>
        </div>
        <div>
          <dt>{t("Minimum views")}</dt>
          <dd>{count(c.min_views_threshold)}</dd>
        </div>
        <div>
          <dt>{t("Deadline")}</dt>
          <dd>{new Date(c.deadline).toLocaleString(locale)}</dd>
        </div>
        <div>
          <dt>{t("Budget")}</dt>
          <dd>{money(c.budget_cap)}</dd>
        </div>
        {brand ? (
          <div>
            <dt>{t("Committed spend")}</dt>
            <dd>{money(c.spent_amount!)}</dd>
          </div>
        ) : null}
      </dl>
      {!brand ? (
        <>
          {active ? (
            <Button onClick={() => open({ kind: "submit", id: c.id })}>
              <Send />
              {t("Submit video")}
            </Button>
          ) : (
            <p>{t("This campaign is closed for new videos.")}</p>
          )}
        </>
      ) : !closed ? (
        <div className="stack">
          <Button
            className="secondary"
            onClick={() => open({ kind: "edit", id: c.id })}
          >
            <SquarePen />
            {t("Edit campaign")}
          </Button>
          {active ? (
            <Button busy={busy} onClick={() => change("paused")}>
              <Pause />
              {t("Pause campaign")}
            </Button>
          ) : Date.parse(c.deadline) > Date.now() ? (
            <Button busy={busy} onClick={() => change("active")}>
              <Play />
              {c.status === "paused"
                ? t("Resume campaign")
                : t("Activate campaign")}
            </Button>
          ) : (
            <p>{t("Update the deadline to accept new submissions.")}</p>
          )}
          {c.status !== "draft" ? (
            unfinished ? (
              <small>
                {t(
                  "Resolve outstanding reviews and revisions before completing the campaign.",
                )}
              </small>
            ) : confirming ? (
              <>
                <p>
                  {t(
                    "Completed campaigns can no longer be edited or reopened.",
                  )}
                </p>
                <Button
                  className="danger"
                  busy={busy}
                  onClick={() => change("completed")}
                >
                  {t("Confirm completion")}
                </Button>
              </>
            ) : (
              <button className="text-btn" onClick={() => setConfirming(true)}>
                {t("Complete campaign")}
              </button>
            )
          ) : null}
        </div>
      ) : null}
      {items.length ? (
        <section>
          <h3>
            {t("Videos")} ({count(items.length)})
          </h3>
          {items.map((s) => (
            <button
              className="related spread"
              key={s.id}
              onClick={() => open({ kind: "review", id: s.id })}
            >
              <span>
                {t(labels[s.platform])} · {count(s.reported_views)} {t("views")}
              </span>
              <Badge value={s.status} />
            </button>
          ))}
        </section>
      ) : null}
    </>
  );
}
function Review({
  sub,
  campaign: c,
  brand,
  payout,
  conflict,
  updatedBudget,
  refreshFailed,
  refresh,
  send,
  busy,
  open,
  dirty,
}: Actions & {
  sub: Submission;
  campaign: Campaign;
  brand: boolean;
  payout?: Payout;
  conflict: boolean;
  updatedBudget: boolean;
  refreshFailed: boolean;
  refresh: () => void;
}) {
  const { t, date, count, creatorName } = useLocale();
  const [decision, setDecision] = useState<
    "changes_requested" | "rejected" | null
  >(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState(false);
  const amount = estimate(c, sub.reported_views);
  const balance = brand ? cents(c.budget_cap) - cents(c.spent_amount!) : 0n;
  function review(status: Submission["status"]) {
    if (status !== "approved" && !feedback.trim()) {
      setError(true);
      return;
    }
    send({
      path: "submissions/" + sub.id + "/review",
      review: { id: sub.id, status },
      body:
        status === "approved"
          ? { status }
          : { status, review_feedback: feedback.trim() },
      success:
        status === "approved"
          ? t("Video approved") + " · " + money(amount)
          : labels[status],
    });
  }
  return (
    <>
      <div className="spread">
        <h2>{c.title}</h2>
        <Badge value={sub.status} />
      </div>
      {demoLink(sub.video_url) ? (
        <div className="sample row">
          <Video />
          {t("Demo video · Sample link only")}
        </div>
      ) : (
        <a
          className="btn secondary"
          target="_blank"
          rel="noreferrer"
          href={sub.video_url}
        >
          {t("Watch on")} {t(labels[sub.platform])}
          <ArrowUpRight />
        </a>
      )}
      <dl className="facts">
        {brand ? (
          <div>
            <dt>{t("Creator")}</dt>
            <dd>{creatorName(sub.creator_id)}</dd>
          </div>
        ) : null}
        <div>
          <dt>{t("Video platform")}</dt>
          <dd>{t(labels[sub.platform])}</dd>
        </div>
        <div>
          <dt>{t("Submitted")}</dt>
          <dd>{date(sub.created_at)}</dd>
        </div>
        <div>
          <dt>{t("Reported views")}</dt>
          <dd>{count(sub.reported_views)}</dd>
        </div>
        {brand && sub.status === "submitted" && !refreshFailed ? (
          <div>
            <dt>{t("Budget left")}</dt>
            <dd>{money(balance)}</dd>
          </div>
        ) : null}
      </dl>
      {sub.notes ? (
        <div>
          <h3>{t("Creator notes")}</h3>
          <p className="feedback">{sub.notes}</p>
        </div>
      ) : null}
      {sub.review_feedback ? (
        <div>
          <h3>{t("Brand feedback")}</h3>
          <p className="feedback">{sub.review_feedback}</p>
        </div>
      ) : null}
      {payout ? (
        <Button onClick={() => open({ kind: "pay", id: payout.id })}>
          {t("View payout ·")} {money(payout.calculated_amount)}
        </Button>
      ) : sub.status !== "rejected" ? (
        <Earnings
          kind={brand ? "brand" : "creator"}
          shortBudget={brand && (amount > balance || refreshFailed)}
          terms={c}
          views={sub.reported_views}
        />
      ) : null}
      {!brand && sub.status === "changes_requested" ? (
        <Button onClick={() => open({ kind: "revise", id: sub.id })}>
          {t("Revise video")}
        </Button>
      ) : null}
      {brand && sub.status === "submitted" ? (
        decision ? (
          <div className="stack">
            <Field
              name="feedback"
              label={
                decision === "rejected"
                  ? t("Reason for rejection")
                  : t("What should change?")
              }
              error={error ? t("Enter feedback for the creator.") : undefined}
            >
              <textarea
                id="feedback"
                name="feedback"
                maxLength={4000}
                value={feedback}
                onChange={(e) => {
                  setFeedback(e.target.value);
                  dirty(true);
                  setError(false);
                }}
              />
            </Field>
            {decision === "rejected" ? (
              <p>
                {t(
                  "Rejection is final. The creator won’t be able to resubmit this video.",
                )}
              </p>
            ) : null}
            <Button
              busy={busy}
              className={decision === "rejected" ? "danger" : ""}
              onClick={() => review(decision)}
            >
              {decision === "rejected"
                ? t("Confirm rejection")
                : t("Send feedback")}
            </Button>
            <button className="text-btn" onClick={() => setDecision(null)}>
              {t("Back")}
            </button>
          </div>
        ) : (
          <>
            {refreshFailed ? (
              <>
                <div className="notice" role="alert">
                  {t(
                    "The current budget is unavailable. Refresh before approving.",
                  )}
                </div>
                <Button onClick={refresh}>{t("Refresh workspace")}</Button>
              </>
            ) : amount > balance ? (
              <BudgetRecovery
                campaign={c}
                missing={amount - balance}
                busy={busy}
                send={send}
                open={open}
              />
            ) : (
              <>
                {updatedBudget && (
                  <p className="budget-ready" role="status">
                    {t("Budget updated. Review the video to approve it.")}
                  </p>
                )}
                {conflict && (
                  <div className="notice" role="alert">
                    {t(
                      "Not enough budget at approval. The video is still in review. Check the refreshed balance and try again.",
                    )}
                  </div>
                )}
                <Button busy={busy} onClick={() => review("approved")}>
                  <Check />
                  {t("Approve ·")} <bdi dir="ltr">{money(amount)}</bdi>
                </Button>
              </>
            )}
            <div className="two review-options">
              <Button
                className="secondary"
                disabled={busy}
                onClick={() => setDecision("changes_requested")}
              >
                <Undo2 />
                {t("Request changes")}
              </Button>
              <Button
                className="danger-outline"
                disabled={busy}
                onClick={() => setDecision("rejected")}
              >
                {t("Reject")}
              </Button>
            </div>
          </>
        )
      ) : null}
      {busy ? <p role="status">{t("Saving…")}</p> : null}
    </>
  );
}
function BudgetRecovery({
  campaign,
  missing,
  busy,
  send,
  open,
}: Pick<Actions, "busy" | "send" | "open"> & {
  campaign: Campaign;
  missing: bigint;
}) {
  const { t, fa } = useLocale();
  const [confirming, setConfirming] = useState(false);
  const increase = useRef<HTMLButtonElement>(null);
  const target = cents(campaign.budget_cap) + missing;
  const expired = status(campaign) === "expired";
  const tooLarge = target > 9999999999999999n;
  return (
    <div className="budget-recovery">
      <div role="alert">
        <b>{t("Not enough budget. This video stays in review.")}</b>
        <p>
          {tooLarge ? (
            t("This amount exceeds the maximum campaign budget.")
          ) : expired ? (
            t(
              "Extend the deadline and increase the budget in campaign settings.",
            )
          ) : fa ? (
            <>
              برای تأیید، بودجه را <bdi dir="ltr">{money(missing)}</bdi> افزایش
              دهید.
            </>
          ) : (
            <>
              Increase the budget by <bdi dir="ltr">{money(missing)}</bdi> to
              approve this video.
            </>
          )}
        </p>
      </div>
      {!tooLarge &&
        (expired ? (
          <Button
            className="secondary"
            disabled={busy}
            onClick={() => open({ kind: "edit", id: campaign.id })}
          >
            {t("Edit campaign")}
          </Button>
        ) : (
          <Button
            ref={increase}
            busy={busy}
            onClick={() => setConfirming(true)}
          >
            {t("Increase budget")}
          </Button>
        ))}
      {confirming && !expired && !tooLarge && (
        <ConfirmAction
          title={t("Increase campaign budget?")}
          cancel={t("Cancel")}
          action={t("Confirm increase")}
          close={() => setConfirming(false)}
          restoreFocus={() => increase.current?.focus()}
          confirm={() =>
            send({
              path: "campaigns/" + campaign.id,
              body: {
                budget_cap:
                  target / 100n + "." + String(target % 100n).padStart(2, "0"),
              },
              success: "Budget updated. Review the video to approve it.",
              stayInReview: true,
            })
          }
        >
          {fa ? (
            <>
              سقف بودجه از <bdi dir="ltr">{money(campaign.budget_cap)}</bdi> به{" "}
              <bdi dir="ltr">{money(target)}</bdi> می‌رسد.{" "}
            </>
          ) : (
            <>
              The budget will increase from {money(campaign.budget_cap)} to{" "}
              {money(target)}.{" "}
            </>
          )}
          {t("You can’t lower it later. The video still needs your approval.")}
        </ConfirmAction>
      )}
    </div>
  );
}
function Payment({
  campaign,
  sub,
  payout: p,
  brand,
  send,
  busy,
  open,
}: Actions & {
  campaign: Campaign;
  sub: Submission;
  payout: Payout;
  brand: boolean;
}) {
  const { t, date, count, creatorName } = useLocale();
  const [confirming, setConfirming] = useState(false);
  const f = p.formula_snapshot;
  return (
    <>
      <div className="spread">
        <h2>{campaign.title}</h2>
        <Badge
          value={cents(p.calculated_amount) === 0n ? "Auto-settled" : p.status}
        />
      </div>
      <Earnings kind="receipt" payout={p} />
      <dl className="facts">
        <div>
          <dt>{t("Approved")}</dt>
          <dd>{date(p.created_at)}</dd>
        </div>
        {p.paid_at && cents(p.calculated_amount) > 0n && (
          <div>
            <dt>{t("Payment recorded")}</dt>
            <dd>{date(p.paid_at)}</dd>
          </div>
        )}
        {brand ? (
          <div>
            <dt>{t("Creator")}</dt>
            <dd>{creatorName(p.creator_id)}</dd>
          </div>
        ) : null}
        <div>
          <dt>{t("Approved views")}</dt>
          <dd>{count(f.reported_views)}</dd>
        </div>
      </dl>
      <p className="settlement-note">
        {cents(p.calculated_amount) === 0n
          ? t(
              "The amount was zero, so the system settled it automatically. No money was due.",
            )
          : p.paid_at
            ? t(
                "The brand recorded an external payment. The cost was counted once, at approval.",
              )
            : brand
              ? t(
                  "Already counted against your budget. Pay the creator outside CreatorPulse, then record it here.",
                )
              : t(
                  "The brand approved this amount. Payment is still pending and takes place outside CreatorPulse.",
                )}
      </p>
      <Button
        className="secondary"
        onClick={() => open({ kind: "review", id: sub.id })}
      >
        {t("View video details")}
      </Button>
      {brand && !p.paid_at ? (
        confirming ? (
          <>
            <p>
              {t("Confirm you paid")} {money(p.calculated_amount)}{" "}
              {t(
                "outside CreatorPulse. This records the payment and cannot be undone.",
              )}
            </p>
            <Button
              busy={busy}
              onClick={() =>
                send({
                  path: "payouts/" + p.id + "/mark-paid",
                  success: t("Payment recorded"),
                })
              }
            >
              {t("Confirm payment")}
            </Button>
            <button className="text-btn" onClick={() => setConfirming(false)}>
              {t("Cancel")}
            </button>
          </>
        ) : (
          <Button onClick={() => setConfirming(true)}>
            {t("Mark as paid")}
          </Button>
        )
      ) : null}
    </>
  );
}

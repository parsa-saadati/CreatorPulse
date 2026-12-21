import * as AlertDialog from "@radix-ui/react-alert-dialog";
import type { ReactNode } from "react";
import { useLocale } from "@/lib/locale";
import { type Terms, type Payout, cents, estimate, money } from "@/lib/data";

type Calculation =
  | {
      kind: "creator" | "brand";
      terms: Terms;
      views?: number;
      shortBudget?: boolean;
    }
  | { kind: "receipt"; payout: Payout };

// Receipts always use the approval snapshot and server total, even if the
// campaign displayed alongside the receipt has since changed.
export function Earnings(props: Calculation) {
  const { t, count, minimum, rate, fa } = useLocale();
  const receipt = props.kind === "receipt" ? props.payout : null;
  const terms =
    props.kind === "receipt" ? props.payout.formula_snapshot : props.terms;
  const views =
    props.kind === "receipt"
      ? props.payout.formula_snapshot.reported_views
      : props.views;
  const total = receipt
    ? cents(receipt.calculated_amount)
    : views === undefined
      ? null
      : estimate(terms, views);
  const missing =
    views === undefined ? 0 : Math.max(0, terms.min_views_threshold - views);
  const fixed = terms.payout_model === "fixed";
  const label = receipt
    ? total === 0n
      ? "No payment due"
      : receipt.paid_at
        ? "Payment recorded"
        : "Amount due"
    : props.kind === "brand"
      ? "Committed on approval"
      : "Estimated earnings";
  return (
    <div
      className={"estimate earnings" + (total === 0n ? " zero" : "")}
      aria-live="polite"
      aria-atomic="true"
      id="earnings"
    >
      <div className="spread">
        <b>{t(label)}</b>
        <strong dir="ltr">{total === null ? "—" : money(total)}</strong>
      </div>
      {total === null || missing ? (
        <p>
          {rate(terms)} · {minimum(terms.min_views_threshold)}
        </p>
      ) : (
        <>
          <div className="earnings-line">
            <span>{t(fixed ? "Fixed payment" : "Base rate")}</span>
            <bdi dir="ltr">{money(terms.base_rate)}</bdi>
          </div>
          {!fixed && views !== undefined ? (
            <div className="earnings-line">
              <span>
                {count(views)} {t("views")} ×{" "}
                <bdi dir="ltr">{money(terms.cpm_rate)}</bdi> {t("per 1,000")}
              </span>
              <bdi dir="ltr">{money(total - cents(terms.base_rate))}</bdi>
            </div>
          ) : null}
          {terms.min_views_threshold ? (
            <p>
              {t("Threshold met")} · {minimum(terms.min_views_threshold)}
            </p>
          ) : null}
        </>
      )}
      {missing ? (
        <p className="shortfall">
          {fa
            ? count(missing) +
              " بازدید دیگر تا حدنصاب. با این تعداد بازدید حتی در صورت تأیید، دستمزدی ثبت نمی‌شود."
            : count(missing) +
              (missing === 1 ? " more view" : " more views") +
              " needed. At this count, approval earns $0.00."}
        </p>
      ) : total === 0n ? (
        <p className="shortfall">
          {t("The rate gives a zero payout for these views.")}
        </p>
      ) : total !== null && props.kind === "creator" ? (
        <p>
          {t(
            "Submitting does not reserve funds. Earnings depend on brand approval and available budget.",
          )}
        </p>
      ) : props.kind === "brand" && !props.shortBudget ? (
        <p>
          {t(
            "Approval commits this amount. Record the payment separately after paying the creator.",
          )}
        </p>
      ) : null}
    </div>
  );
}

export function ConfirmAction({
  title,
  children,
  action,
  cancel,
  close,
  restoreFocus,
  confirm,
}: {
  title: string;
  children: ReactNode;
  action: string;
  cancel: string;
  close: () => void;
  restoreFocus: () => void;
  confirm: () => void;
}) {
  return (
    <AlertDialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="backdrop discard-backdrop" />
        <AlertDialog.Content
          className="modal discard stack"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreFocus();
          }}
        >
          <AlertDialog.Title>{title}</AlertDialog.Title>
          <AlertDialog.Description>{children}</AlertDialog.Description>
          <div className="two">
            <AlertDialog.Cancel className="btn secondary">
              {cancel}
            </AlertDialog.Cancel>
            <AlertDialog.Action className="btn" onClick={confirm}>
              {action}
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

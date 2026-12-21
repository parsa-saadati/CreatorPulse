export type Role = "brand_admin" | "creator";
export type User = {
  id: string;
  full_name: string;
  email: string;
  role: Role;
  is_demo: boolean;
};
export type Terms = {
  payout_model: "fixed" | "tiered_cpm";
  base_rate: string;
  cpm_rate: string;
  min_views_threshold: number;
};
export type Campaign = Terms & {
  id: string;
  title: string;
  brief: string;
  budget_cap: string;
  spent_amount?: string;
  deadline: string;
  status: "draft" | "active" | "paused" | "completed";
  created_at: string;
};
export type Platform = "instagram" | "tiktok" | "youtube";
export type Submission = {
  id: string;
  campaign_id: string;
  creator_id: string;
  status: "submitted" | "changes_requested" | "rejected" | "approved";
  video_url: string;
  platform: Platform;
  reported_views: number;
  notes: string | null;
  reviewed_at: string | null;
  review_feedback: string | null;
  created_at: string;
};
export type Payout = {
  id: string;
  creator_id: string;
  submission_id: string;
  status: "paid" | "pending";
  calculated_amount: string;
  formula_snapshot: Terms & { reported_views: number };
  paid_at: string | null;
  created_at: string;
};
export type Report =
  | {
      role: "brand_admin";
      budget_cap: string;
      spent_amount: string;
      remaining: string;
      approved_views: number;
      effective_cpm: string | null;
    }
  | {
      role: "creator";
      pending: string;
      paid: string;
      approval_rate: number | null;
    };
export type Workspace = {
  report: Report;
  campaigns: Campaign[];
  submissions: Submission[];
  payouts: Payout[];
};
export type Task =
  | { kind: "create" }
  | {
      kind: "campaign" | "edit" | "review" | "pay" | "submit" | "revise";
      id: string;
    };
export const labels: Record<string, string> = {
  changes_requested: "Changes requested",
  submitted: "In review",
  approved: "Approved",
  rejected: "Rejected",
  pending: "Pending",
  paid: "Paid",
  draft: "Draft",
  paused: "Paused",
  active: "Active",
  completed: "Completed",
  expired: "Expired",
  instagram: "Instagram",
  youtube: "YouTube",
  tiktok: "TikTok",
};
export function status(c: Campaign) {
  return c.status === "active" && Date.parse(c.deadline) <= Date.now()
    ? "expired"
    : c.status;
}
export const cents = (value: string) => BigInt(value.replace(".", ""));
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
export function money(value: bigint | string) {
  const n = typeof value === "bigint" ? value : cents(value);
  const a = n < 0n ? -n : n;
  return (
    (n < 0n ? "−" : "") +
    usd.format(a / 100n) +
    "." +
    String(a % 100n).padStart(2, "0")
  );
}
export const sum = (values: string[]) =>
  values.reduce((n, v) => n + cents(v), 0n);
export function estimate(terms: Terms, views: number) {
  if (!Number.isInteger(views) || views < 0 || views > 2147483647)
    throw Error("Invalid view count");
  if (views < terms.min_views_threshold) return 0n;
  return (
    cents(terms.base_rate) +
    (terms.payout_model === "fixed"
      ? 0n
      : (cents(terms.cpm_rate) * BigInt(views) + 500n) / 1000n)
  );
}
export const demoLink = (url: string) => url.includes("watch?v=cpDemoVid");

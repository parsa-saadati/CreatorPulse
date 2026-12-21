import { ApiError } from "./api";
import {
  cents,
  estimate,
  status,
  sum,
  type User,
  type Campaign,
  type Submission,
  type Payout,
  type Report,
  type Role,
} from "./data";

export const visitor = (role: Role): User => ({
  role,
  id: role === "creator" ? "c2a876" : "b7d041",
  full_name: role === "creator" ? "Kai Lee" : "Northline Studio",
  email: "",
  is_demo: true,
});
type State = {
  expires: number;
  campaigns: Campaign[];
  submissions: Submission[];
  payouts: Payout[];
};
const creator = visitor("creator").id;
const decimal = (n: bigint) =>
  String(n / 100n) + "." + String(n % 100n).padStart(2, "0");
const stamp = (days = 0) =>
  new Date(Date.now() + days * 86400000).toISOString();
const sample = (n: number) => "https://www.youtube.com/watch?v=cpDemoVid0" + n;
const fresh = () => crypto.randomUUID();
function approve(s: State, sub: Submission, c: Campaign, now: string) {
  const amount = estimate(c, sub.reported_views);
  const next = cents(c.spent_amount!) + amount;
  if (next > cents(c.budget_cap))
    throw new ApiError(409, "insufficient_budget", "Not enough budget.");
  c.spent_amount = decimal(next);
  sub.status = "approved";
  sub.reviewed_at = now;
  sub.review_feedback = null;
  const { payout_model, base_rate, cpm_rate, min_views_threshold } = c;
  s.payouts.unshift({
    id: fresh(),
    creator_id: sub.creator_id,
    submission_id: sub.id,
    calculated_amount: decimal(amount),
    created_at: now,
    paid_at: amount ? null : now,
    status: amount ? "pending" : "paid",
    formula_snapshot: {
      payout_model,
      base_rate,
      cpm_rate,
      min_views_threshold,
      reported_views: sub.reported_views,
    },
  });
}
export function seed(): State {
  const campaigns: Campaign[] = [
    ["Trail kit", "Pack for a day hike and show how the rain cover fits."],
    ["Morning pour", "Film a quiet brewing routine with the travel mug."],
    [
      "Studio lights",
      "Show a desk setup before and after switching on the lamp.",
    ],
    ["Winter layers", "Compare three outfits for a cold commute."],
  ].map(([title, brief], i) => ({
    id: fresh(),
    title,
    brief,
    created_at: stamp(-12 - i),
    deadline: stamp(14 + i * 3),
    status: i === 3 ? "draft" : i === 2 ? "paused" : "active",
    spent_amount: "0.00",
    budget_cap: i === 0 ? "16.25" : "500.00",
    payout_model: i % 2 ? "fixed" : "tiered_cpm",
    base_rate: i % 2 ? "45.00" : "10.00",
    cpm_rate: i % 2 ? "0.00" : "2.50",
    min_views_threshold: i % 2 ? 0 : 1000,
  }));
  const s: State = {
    expires: Date.now() + 7 * 86400000,
    campaigns,
    submissions: [],
    payouts: [],
  };
  for (const [i, index] of [0, 0, 1, 1, 2, 1].entries()) {
    const sub: Submission = {
      id: fresh(),
      campaign_id: campaigns[index].id,
      creator_id: i === 1 ? "ae184b" : creator,
      video_url: sample(i),
      platform: "youtube",
      reported_views: i < 2 ? 2500 : 1800 + i * 300,
      created_at: stamp(-i - 1),
      status: "submitted",
      notes: i < 2 ? "Take " + (i ? "B" : "A") : null,
      reviewed_at: null,
      review_feedback: null,
    };
    s.submissions.push(sub);
    if (i === 3)
      Object.assign(sub, {
        status: "changes_requested",
        reviewed_at: stamp(-2),
        review_feedback: "Please add captions.",
      });
    if (i >= 4) approve(s, sub, campaigns[index], stamp(-i));
  }
  Object.assign(s.payouts[0], { status: "paid", paid_at: stamp(-2) });
  return s;
}
const key = "cp-demo-v1:" + process.env.NEXT_PUBLIC_BASE_PATH;
let state: State | undefined;
function persist(s: State) {
  state = s;
  try {
    sessionStorage.setItem(key, JSON.stringify(s));
  } catch {
    /* In-memory fallback for restricted storage. */
  }
}
export function resetDemo() {
  persist(seed());
}
function load(): State {
  if (!state) {
    try {
      const cached = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (
        cached?.campaigns?.[0] &&
        cached.expires > Date.now() &&
        Array.isArray(cached.payouts) &&
        Array.isArray(cached.submissions)
      )
        state = cached;
    } catch {
      /* Fresh visit */
    }
    if (!state) resetDemo();
  }
  return state!;
}
function report(s: State, role: Role): Report {
  if (role === "creator") {
    const rows = s.submissions.filter(
      (v) =>
        v.creator_id === creator && ["approved", "rejected"].includes(v.status),
    );
    const total = (status: string) =>
      decimal(
        sum(
          s.payouts
            .filter((p) => p.creator_id === creator && p.status === status)
            .map((p) => p.calculated_amount),
        ),
      );
    return {
      role,
      paid: total("paid"),
      pending: total("pending"),
      approval_rate: rows.length
        ? rows.filter((v) => v.status === "approved").length / rows.length
        : null,
    };
  }
  const cap = sum(s.campaigns.map((c) => c.budget_cap)),
    spent = sum(s.campaigns.map((c) => c.spent_amount!));
  const views = s.submissions.reduce(
    (n, v) => n + (v.status === "approved" ? v.reported_views : 0),
    0,
  );
  return {
    role,
    spent_amount: decimal(spent),
    budget_cap: decimal(cap),
    remaining: decimal(cap - spent),
    approved_views: views,
    effective_cpm: views
      ? decimal((spent * 1000n + BigInt(views) / 2n) / BigInt(views))
      : null,
  };
}
export function workspace(role: Role) {
  const s = load();
  const mine = (v: { creator_id: string }) =>
    role === "brand_admin" || v.creator_id === creator;
  return {
    report: report(s, role),
    campaigns: s.campaigns,
    submissions: s.submissions.filter(mine),
    payouts: s.payouts.filter(mine),
  };
}
// Only receives validated commands from the visitor's editor. No server credentials or network.
export function change(path: string, method: string, body: unknown) {
  const s = structuredClone(load());
  const [resource, id, action] = path.split("/");
  const now = stamp();
  const c = s.campaigns.find((row) => row.id === id);
  const sub = s.submissions.find((row) => row.id === id);
  const payout = s.payouts.find((row) => row.id === id);
  const conflict = () => {
    throw new ApiError(
      409,
      "conflict",
      "This item changed. Refresh and try again.",
    );
  };
  let result: { id: string };
  if (resource === "campaigns" && !id && method === "POST") {
    const draft = {
      ...(body as Campaign),
      id: fresh(),
      created_at: now,
      status: "draft" as const,
      spent_amount: "0.00",
    };
    s.campaigns.unshift(draft);
    result = draft;
  } else if (c && resource === "campaigns" && !action) {
    const patch = body as Partial<Campaign>;
    if (patch.budget_cap && cents(patch.budget_cap) < cents(c.spent_amount!))
      return conflict();
    if (patch.status === "active" && Date.parse(c.deadline) <= Date.now())
      return conflict();
    result = Object.assign(c, patch);
  } else if (c && action === "submissions" && status(c) === "active") {
    const row = {
      ...(body as Submission),
      id: fresh(),
      campaign_id: c.id,
      creator_id: creator,
      status: "submitted" as const,
      created_at: now,
      reviewed_at: null,
      review_feedback: null,
    };
    s.submissions.unshift(row);
    result = row;
  } else if (
    sub &&
    action === "resubmit" &&
    sub.status === "changes_requested"
  ) {
    result = Object.assign(sub, body, {
      status: "submitted",
      reviewed_at: null,
      review_feedback: null,
    });
  } else if (sub && action === "review") {
    const decision = body as Pick<Submission, "status" | "review_feedback">;
    if (sub.status === "approved" && decision.status === "approved") return sub;
    if (sub.status !== "submitted") return conflict();
    if (decision.status === "approved")
      approve(
        s,
        sub,
        s.campaigns.find((row) => row.id === sub.campaign_id)!,
        now,
      );
    else Object.assign(sub, decision, { reviewed_at: now });
    result = sub;
  } else if (payout && action === "mark-paid") {
    if (!payout.paid_at)
      Object.assign(payout, { status: "paid", paid_at: now });
    result = payout;
  } else return conflict();
  persist(s);
  return result;
}

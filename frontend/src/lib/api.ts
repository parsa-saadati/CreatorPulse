import type {
  User,
  Report,
  Workspace,
  Campaign,
  Submission,
  Payout,
} from "./data";
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/v1/" + path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    signal,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null)
    throw new ApiError(
      response.status,
      data?.code ?? "offline",
      data?.message ?? "Couldn’t reach the workspace. Please try again.",
    );
  return data;
}
export function message(error: unknown) {
  if (error instanceof ApiError)
    return error.code === "insufficient_budget"
      ? "Not enough budget. Increase the campaign budget and try again."
      : error.message;
  return "Couldn’t connect. Check your connection and try again.";
}
export async function getWorkspace(
  user: User,
  signal: AbortSignal,
): Promise<Workspace> {
  const [campaigns, submissions, payouts, report] = await Promise.all([
    api<Campaign[]>("campaigns", "GET", undefined, signal),
    api<Submission[]>("submissions", "GET", undefined, signal),
    api<Payout[]>("payouts", "GET", undefined, signal),
    api<Report>("analytics/overview", "GET", undefined, signal),
  ]);
  const known = new Set(campaigns.map((c) => c.id));
  const past =
    user.role === "creator"
      ? Array.from(new Set(submissions.map((s) => s.campaign_id))).filter(
          (id) => !known.has(id),
        )
      : [];
  const history = await Promise.all(
    past.map((id) =>
      api<Campaign>("campaigns/" + id, "GET", undefined, signal),
    ),
  );
  if (report.role !== user.role)
    throw new ApiError(401, "session", "Session expired.");
  return {
    report,
    campaigns: [...campaigns, ...history],
    submissions,
    payouts,
  };
}

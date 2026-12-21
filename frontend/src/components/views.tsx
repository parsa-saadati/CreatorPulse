import { useLocale } from "@/lib/locale";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  Clock3,
  Coins,
  Eye,
  Film,
  Layers,
  Search,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Badge, Button, Empty } from "./ui";
import { Art } from "./art";
import {
  type Workspace,
  type Task,
  type Campaign,
  labels,
  money,
  status,
  sum,
  cents,
} from "@/lib/data";
const Chart = dynamic(() => import("./chart"), {
  ssr: false,
  loading: () => (
    <div className="panel skeleton">
      <i />
    </div>
  ),
});
type Props = {
  brand: boolean;
  view: string;
  data: Workspace;
  open: (task: Task) => void;
};
function Stats({ items }: { items: [string, string, LucideIcon][] }) {
  return (
    <dl className="stats">
      {items.map(([name, value, Icon]) => (
        <div key={name}>
          <dt className="row">
            <Icon />
            {name}
          </dt>
          <dd className="display">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function useViewLink() {
  const path = usePathname();
  const creator = useSearchParams().get("role") === "creator";
  return path.startsWith("/demo")
    ? creator
      ? "/demo/?role=creator&view="
      : "/demo/?view="
    : "/?view=";
}
function Tabs({ view, items }: { view: string; items: [string, string][] }) {
  const { t } = useLocale();
  const link = useViewLink();
  const current = useSearchParams().get("filter") ?? "";
  return (
    <nav aria-label={t("Filter by status")} className="tabs">
      {items.map(([value, label]) => (
        <Link
          key={value}
          scroll={false}
          href={link + view + (value ? "&filter=" + value : "")}
          aria-current={current === value ? "true" : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
function Find({
  value,
  update,
}: {
  value: string;
  update: (s: string) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="input-icon find">
      <Search />
      <input
        type="search"
        aria-label={t("Search campaigns")}
        placeholder={t("Search campaigns…")}
        name="search"
        autoComplete="off"
        value={value}
        onChange={(e) => update(e.target.value)}
      />
    </div>
  );
}

function Budget({ c }: { c: Campaign }) {
  const { t } = useLocale();
  return (
    <div className="budget">
      <span>
        {money(c.spent_amount!)}{" "}
        <small>
          {t("of")} {money(c.budget_cap)}
        </small>
      </span>
      <progress
        aria-label={t("Budget spent for") + " " + c.title}
        value={Number(c.spent_amount)}
        max={Number(c.budget_cap)}
      />
    </div>
  );
}
export function Content({ brand, view, data, open }: Props) {
  const { t, date, count, creatorName, rate, minimum } = useLocale();
  const { campaigns, submissions, payouts, report } = data;
  const [search, setSearch] = useState("");
  const link = useViewLink();
  const filter = useSearchParams().get("filter") ?? "";
  const titles = new Map(campaigns.map((c) => [c.id, c]));
  const videos = new Map(submissions.map((s) => [s.id, s]));
  const visible = campaigns.filter(
    (c) =>
      (brand ? !filter || filter === status(c) : status(c) === "active") &&
      c.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const queue = submissions.filter((s) => s.status === "submitted");
  const approved = submissions.filter((s) => s.status === "approved");
  const pending =
    report.role === "creator"
      ? cents(report.pending)
      : sum(
          payouts
            .filter((p) => p.status === "pending")
            .map((p) => p.calculated_amount),
        );
  const paid =
    report.role === "creator"
      ? cents(report.paid)
      : sum(
          payouts
            .filter((p) => p.status === "paid")
            .map((p) => p.calculated_amount),
        );
  const spent =
    report.role === "brand_admin" ? cents(report.spent_amount) : paid + pending;
  const overview = view === "overview";
  const videoRows = overview
    ? queue.slice(0, 5)
    : submissions.filter((s) => !filter || s.status === filter);
  const records = payouts.filter((p) => !filter || p.status === filter);
  const searchBox = <Find value={search} update={setSearch} />;
  const videoList = (
    <section className="panel">
      {overview ? (
        <div className="spread panel-head">
          <h2>
            {t("Review queue")}{" "}
            <span className="counter">{count(queue.length)}</span>
          </h2>
          <Link className="text-btn" href={link + "reviews"}>
            {t("View all")}
            <ArrowRight />
          </Link>
        </div>
      ) : null}
      {videoRows.length ? (
        <ul>
          {videoRows.map((s) => {
            const title = titles.get(s.campaign_id)?.title ?? t("Campaign");
            return (
              <li key={s.id}>
                <button
                  className="list-item video-row"
                  onClick={() => open({ kind: "review", id: s.id })}
                >
                  <Art title={title} />
                  <span className="row-title">
                    <strong>{title}</strong>
                    <small>
                      {t(labels[s.platform])}{" "}
                      {brand ? " · " + creatorName(s.creator_id) : ""}
                    </small>
                  </span>
                  <span className="pair">
                    {count(s.reported_views)}
                    <small>{t("Reported views")}</small>
                  </span>
                  {!overview ? (
                    <span className="pair desktop-only">
                      {date(s.created_at)}
                      <small>{t("Submitted")}</small>
                    </span>
                  ) : null}
                  {overview ? (
                    <span className="quick">{t("Review")}</span>
                  ) : (
                    <Badge value={s.status} />
                  )}
                  <ChevronRight />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty
          title={overview ? t("You’re all caught up") : t("No matching videos")}
        >
          <p>
            {brand
              ? t("New submissions will appear here.")
              : t("Explore a campaign and submit your video.")}
          </p>
          {!brand ? (
            <Link href={link + "explore"} className="text-btn">
              {t("Explore campaigns")}
            </Link>
          ) : null}
        </Empty>
      )}
    </section>
  );
  if (overview && report.role === "brand_admin")
    return (
      <div className="stack page-body">
        <Stats
          items={[
            [
              t("Active campaigns"),
              count(campaigns.filter((c) => status(c) === "active").length),
              Layers,
            ],
            [t("Approved views"), count(report.approved_views), Eye],
            [t("Committed spend"), money(spent), Wallet],
            [t("Budget left"), money(report.remaining), Coins],
          ]}
        />
        <div className="overview">
          {videoList}
          <Chart campaigns={campaigns} cpm={report.effective_cpm} />
        </div>
        <section className="panel">
          <div className="panel-head spread">
            <h2>{t("Campaigns")}</h2>
            <Link className="text-btn" href={link + "campaigns"}>
              {t("Manage all")}
              <ArrowRight />
            </Link>
          </div>
          {campaigns.length ? (
            campaigns
              .slice(0, 4)
              .map((c) => <CampaignRow key={c.id} c={c} open={open} />)
          ) : (
            <Empty title={t("Start your first campaign")}>
              <Button onClick={() => open({ kind: "create" })}>
                {t("Create campaign")}
              </Button>
            </Empty>
          )}
        </section>
      </div>
    );
  if (view === "campaigns")
    return (
      <div className="stack">
        <div className="spread tools">
          <Tabs
            view={view}
            items={[
              ["", t("All")],
              ["active", t("Active")],
              ["draft", t("Draft")],
              ["paused", t("Paused")],
              ["completed", t("Completed")],
              ["expired", t("Expired")],
            ]}
          />
          {searchBox}
        </div>
        <section className="panel">
          {visible.length ? (
            visible.map((c) => <CampaignRow key={c.id} c={c} open={open} />)
          ) : (
            <Empty title={t("No matching campaigns")}>
              <p>{t("Try a different filter or create a campaign.")}</p>
            </Empty>
          )}
        </section>
      </div>
    );
  if (view === "explore")
    return (
      <div className="stack page-body">
        <Stats
          items={[
            [
              t("Open campaigns"),
              count(campaigns.filter((c) => status(c) === "active").length),
              Layers,
            ],
            [t("My videos"), count(submissions.length), Film],
            [t("Pending earnings"), money(pending), Clock3],
            [t("Paid earnings"), money(paid), Wallet],
          ]}
        />
        <div className="spread tools">
          <h2>{t("Open briefs")}</h2>
          {searchBox}
        </div>
        {visible.length ? (
          <div className="brief-grid">
            {visible.map((c) => (
              <article className="panel brief" key={c.id}>
                <Art title={c.title} large />
                <div className="brief-body">
                  <div className="row small">
                    <CalendarDays />
                    {t("Due")} {date(c.deadline)}
                  </div>
                  <h2>{c.title}</h2>
                  <p>{c.brief}</p>
                  <div className="terms">
                    <strong>{rate(c)}</strong>
                    <small>{minimum(c.min_views_threshold)}</small>
                  </div>
                  <Button onClick={() => open({ kind: "campaign", id: c.id })}>
                    {t("View brief")} <ArrowRight />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty title={t("No open briefs found")}>
            <p>
              {search
                ? t("Try a different campaign name.")
                : t("Check back when a brand starts a new campaign.")}
            </p>
          </Empty>
        )}
      </div>
    );
  if (view === "videos" || view === "reviews")
    return (
      <div className="stack page-body">
        {!brand ? (
          <Stats
            items={[
              [t("Videos"), count(submissions.length), Film],
              [t("In review"), count(queue.length), Clock3],
              [t("Approved"), count(approved.length), CircleCheck],
              [
                t("Approval rate"),
                report.role === "creator" && report.approval_rate !== null
                  ? count(Math.round(report.approval_rate * 100)) + "%"
                  : "—",
                Eye,
              ],
            ]}
          />
        ) : null}
        <Tabs
          view={view}
          items={[
            ["", t("All videos")],
            ["submitted", t("In review")],
            ["changes_requested", t("Changes requested")],
            ["approved", t("Approved")],
            ["rejected", t("Rejected")],
          ]}
        />
        {videoList}
      </div>
    );
  return (
    <div className="stack page-body">
      <Stats
        items={[
          [
            brand ? t("Committed spend") : t("Total earnings"),
            money(spent),
            Wallet,
          ],
          [t("Pending"), money(pending), Clock3],
          [t("Paid"), money(paid), CircleCheck],
        ]}
      />
      <Tabs
        view={view}
        items={[
          ["", t("All")],
          ["pending", t("Pending")],
          ["paid", t("Paid")],
        ]}
      />
      <section className="panel">
        {records.length ? (
          records.map((p) => {
            const video = videos.get(p.submission_id)!;
            const title =
              titles.get(video?.campaign_id)?.title ?? t("Campaign");
            return (
              <button
                className="list-item payment-row"
                key={p.id}
                onClick={() => open({ kind: "pay", id: p.id })}
              >
                <Art title={title} />
                <span className="row-title">
                  <strong>{title}</strong>
                  <small>
                    {brand
                      ? creatorName(p.creator_id)
                      : t(labels[video?.platform])}{" "}
                    · {date(p.created_at)}
                  </small>
                </span>
                <span className="pair desktop-only">
                  {count(p.formula_snapshot.reported_views)}
                  <small>{t("Views")}</small>
                </span>
                <b>{money(p.calculated_amount)}</b>
                <Badge
                  value={
                    cents(p.calculated_amount) === 0n
                      ? "Auto-settled"
                      : p.status
                  }
                />
                <ChevronRight />
              </button>
            );
          })
        ) : (
          <Empty title={t("No matching payouts")}>
            <p>{t("Payouts appear here once a video is approved.")}</p>
          </Empty>
        )}
      </section>
    </div>
  );
}
function CampaignRow({ c, open }: { c: Campaign; open: Props["open"] }) {
  const { t, date, rate } = useLocale();
  return (
    <button
      className="list-item campaign-row"
      onClick={() => open({ kind: "campaign", id: c.id })}
    >
      <Art title={c.title} />
      <span className="row-title">
        <strong>{c.title}</strong>
        <small>{rate(c)}</small>
      </span>
      <span className="pair desktop-only">
        {date(c.deadline)}
        <small>{t("Deadline")}</small>
      </span>
      <Budget c={c} />
      <Badge value={status(c)} />
      <ChevronRight />
    </button>
  );
}

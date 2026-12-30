import { useLocale, LanguageSwitch } from "@/lib/locale";
import { useEffect, useState } from "react";
import { useQuery, useIsMutating } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  ArrowLeftRight,
  LayoutDashboard,
  Layers,
  Wallet,
  Compass,
  Clapperboard,
  Inbox,
  LogOut,
  Menu as Bars,
  ChevronDown,
  Plus,
  RefreshCw,
  Activity,
  ArrowUpRight,
} from "lucide-react";
import { getWorkspace, ApiError, message } from "@/lib/api";
import type { User, Task } from "@/lib/data";
import { Button, Logo, Problem, Loading } from "./ui";
import { Guide } from "./guide";
import { workspace } from "@/lib/sandbox";
import { Content } from "./views";
const Editor = dynamic(() => import("./editor"), {
  loading: () => (
    <div className="backdrop">
      <Loading />
    </div>
  ),
});
const brandLinks = [
  ["overview", "Overview", LayoutDashboard],
  ["campaigns", "Campaigns", Layers],
  ["reviews", "Review queue", Inbox],
  ["payouts", "Payouts", Wallet],
] as const;
const creatorLinks = [
  ["explore", "Explore", Compass],
  ["videos", "My videos", Clapperboard],
  ["earnings", "Earnings", Wallet],
] as const;
type Props = {
  sandbox?: boolean;
  user: User;
  expire: () => void;
  logout: () => void;
  switchRole: () => void;
};
export default function Studio({
  sandbox = false,
  user,
  expire,
  logout,
  switchRole,
}: Props) {
  const { fa, t, count, dir } = useLocale();
  const params = useSearchParams();
  const brand = user.role === "brand_admin";
  const links = brand ? brandLinks : creatorLinks;
  const [view, label] =
    links.find(([id]) => id === params.get("view")) ?? links[0];
  const [task, setTask] = useState<Task | null>(null);
  const mutating = useIsMutating() > 0;
  const query = useQuery({
    queryKey: ["workspace", user.id],
    queryFn: ({ signal }) =>
      sandbox ? workspace(user.role) : getWorkspace(user, signal),
    refetchOnWindowFocus: !task,
  });
  const { error, data } = query;
  const expired = error instanceof ApiError && error.status === 401;
  useEffect(() => {
    if (expired) expire();
  }, [expired, expire]);
  const pending =
    data?.submissions.filter(
      (s) => s.status === (brand ? "submitted" : "changes_requested"),
    ).length ?? 0;

  const role = brand ? "Brand" : "Creator";
  const nav = links.map(([id, title, Icon]) => (
    <Link
      className="nav-link"
      key={id}
      aria-current={id === view ? "page" : undefined}
      href={
        (sandbox
          ? brand
            ? "/demo/?view="
            : "/demo/?role=creator&view="
          : "/?view=") + id
      }
    >
      <Icon />
      {t(title)}
      {(id === "reviews" || id === "videos") && pending > 0 ? (
        <span className="counter">{count(pending)}</span>
      ) : null}
    </Link>
  ));
  const switchText = brand ? t("Switch to creator") : t("Switch to brand");
  const heading = view === "explore" ? "Explore campaigns" : label;
  if (expired) return <Loading />;
  return (
    <div className="workspace">
      <a href="#main" className="skip">
        {t("Skip to content")}
      </a>
      <aside className="rail">
        <Logo />
        <nav aria-label={t("Workspace")}>{nav}</nav>
        <Link href={sandbox ? "/" : "/status"} className="nav-link system">
          <Activity />
          {sandbox ? (fa ? "صفحهٔ اصلی" : "Back to home") : t("System status")}
          <ArrowUpRight />
        </Link>
      </aside>
      <div className="frame">
        <header className="bar">
          <Menu.Root dir={dir}>
            <Menu.Trigger
              className="icon-btn mobile-trigger"
              aria-label={t("Open navigation")}
            >
              <Bars />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content className="menu" align="start" sideOffset={8}>
                {nav.map((link) => (
                  <Menu.Item asChild key={link.key}>
                    {link}
                  </Menu.Item>
                ))}
                <Menu.Item asChild>
                  <Link className="nav-link" href={sandbox ? "/" : "/status"}>
                    <Activity />
                    {sandbox
                      ? fa
                        ? "صفحهٔ اصلی"
                        : "Back to home"
                      : t("System status")}
                  </Link>
                </Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          <div className="bar-title">
            <span className="desktop-only">{t(role + " workspace")}</span>
            <span className="mobile-word">CreatorPulse</span>
            {user.is_demo ? (
              <span className="demo-flag">{t("Demo")}</span>
            ) : null}
          </div>
          <div className="row">
            <LanguageSwitch />
            {user.is_demo ? (
              <button
                className="switch"
                disabled={mutating}
                onClick={switchRole}
                aria-label={switchText}
              >
                <ArrowLeftRight />
                <span>{switchText}</span>
              </button>
            ) : null}
            <Menu.Root dir={dir}>
              <Menu.Trigger className="profile" aria-label={t("Account menu")}>
                <span className="avatar">
                  {user.full_name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join("")
                    .toUpperCase()}
                </span>
                <span className="desktop-only truncate">{user.full_name}</span>
                <ChevronDown />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content className="menu" align="end" sideOffset={9}>
                  <div className="account">
                    <strong>{user.full_name}</strong>
                    <small>
                      {user.is_demo ? t(role + " demo") : user.email}
                    </small>
                  </div>
                  {user.is_demo ? (
                    <Menu.Item
                      className="nav-link"
                      disabled={mutating}
                      onSelect={switchRole}
                    >
                      <ArrowLeftRight />
                      {switchText}
                    </Menu.Item>
                  ) : null}
                  <Menu.Item
                    className="nav-link"
                    disabled={mutating}
                    onSelect={logout}
                  >
                    <LogOut />
                    {sandbox
                      ? fa
                        ? "خروج از دمو"
                        : "Exit demo"
                      : t("Sign out")}
                  </Menu.Item>
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
          </div>
        </header>
        <main id="main" className="desk">
          <div className="spread page-heading">
            <h1>{t(heading)}</h1>
            <div className="row">
              <button
                className="icon-btn"
                aria-label={t("Refresh workspace")}
                title={t("Refresh workspace")}
                disabled={query.isFetching || mutating}
                onClick={() => query.refetch()}
              >
                <RefreshCw className={query.isFetching ? "spin" : ""} />
              </button>
              {brand && ["overview", "campaigns"].includes(view) ? (
                <Button
                  onClick={() => setTask({ kind: "create" })}
                  aria-label={t("New campaign")}
                >
                  <Plus />
                  <span>{t("New campaign")}</span>
                </Button>
              ) : null}
            </div>
          </div>
          {sandbox ||
          (user.is_demo && process.env.NEXT_PUBLIC_LIVE_DEMO === "1") ? (
            <Guide brand={brand} live={!sandbox} />
          ) : null}
          {error ? (
            <Problem retry={() => query.refetch()} detail={message(error)} />
          ) : data ? (
            <Content
              key={view}
              view={view}
              data={data}
              brand={brand}
              open={setTask}
            />
          ) : (
            <div className="skeleton" role="status">
              <span className="sr-only">{t("Loading campaigns…")}</span>
              <i />
              <i />
              <i />
            </div>
          )}
          {data && task ? (
            <Editor
              sandbox={sandbox}
              key={task.kind}
              refreshFailed={query.isRefetchError}
              refresh={() => void query.refetch()}
              user={user}
              task={task}
              data={data}
              open={setTask}
              close={() => setTask(null)}
              expire={expire}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
}

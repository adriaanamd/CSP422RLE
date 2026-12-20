import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  ClipboardList,
  Clock3,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  UserRoundPlus,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet, useLocation } from "../../lib/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Brand, Button, Heading, Notice, Theme, btn, panel } from "../../components/ui";
import { duration, pretty, today } from "../../lib/dates";
import { useStore } from "../../services/store";
import { AttendanceTable, ClockActions } from "../attendance/Ledger";
import { complete, net } from "../attendance/rules";

const core = [
  ["Overview", "/dashboard", LayoutDashboard],
  ["Attendance ledger", "/dashboard/ledger", CalendarDays],
  ["Reports", "/dashboard/reports", FileText],
] as const;
const publishing = [
  ["Vlog CMS", "/dashboard/vlog", BookOpen],
  ["Vlog analytics", "/dashboard/vlog/analytics", ChartNoAxesCombined],
  ["Comments", "/dashboard/vlog/comments", MessageSquare],
] as const;
const admin = [
  ["Company & practicum", "/dashboard/settings/company", Building2],
  ["Adviser access", "/dashboard/settings/adviser", UserRoundPlus],
  ["Audit log", "/dashboard/audit", Shield],
] as const;
const account = [["Account", "/dashboard/settings/account", Settings]] as const;
export function WorkLayout() {
  const { state, role, signOut } = useStore();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("ojt-sidebar") === "true");
  const [mobile, setMobile] = useState(false);
  const location = useLocation();
  useEffect(() => {
    if (!mobile) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobile(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobile]);
  const groups =
    role === "student"
      ? ([
          ["Workspace", core],
          ["Publishing", publishing],
          ["Administration", admin],
          ["Preferences", account],
        ] as const)
      : ([
          ["Workspace", core],
          ["Preferences", account],
        ] as const);
  return (
    <div className="min-h-screen bg-paper lg:flex">
      <aside
        aria-label="Workspace sidebar"
        className={`${mobile ? "flex" : "hidden"} fixed inset-y-0 left-0 z-30 w-[min(18rem,calc(100vw-2.5rem))] shrink-0 flex-col overflow-auto border-r border-line bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:sticky lg:top-0 lg:flex lg:h-screen ${collapsed ? "lg:w-[78px]" : "lg:w-64"}`}
      >
        <div
          className={`flex min-h-12 items-center ${collapsed ? "lg:justify-center" : "justify-between"} gap-2`}
        >
          <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
            <Brand compact />
          </div>
          <Button
            className="size-11 shrink-0 px-0 lg:hidden"
            aria-label="Close navigation"
            onClick={() => setMobile(false)}
          >
            <X size={18} />
          </Button>
          <Button
            className="hidden size-11 shrink-0 px-0 lg:inline-flex"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              localStorage.setItem("ojt-sidebar", String(!collapsed));
              setCollapsed(!collapsed);
            }}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </Button>
        </div>
        <nav className="mt-4 grid gap-4" aria-label="Workspace navigation">
          {groups.map(([group, links]) => (
            <div key={group}>
              <p
                className={`mb-1 px-3 text-xs font-bold tracking-widest text-muted uppercase ${collapsed ? "lg:sr-only" : ""}`}
              >
                {group}
              </p>
              {links.map(([name, url, Icon]) => (
                <NavLink
                  key={url}
                  to={url}
                  end={url !== "/dashboard/ledger"}
                  onClick={() => setMobile(false)}
                  title={name}
                  aria-label={name}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center gap-3 rounded-lg px-3 font-semibold ${collapsed ? "lg:justify-center" : ""} ${isActive || (url === "/dashboard/vlog" && /^\/dashboard\/vlog\/(new|[^/]+\/edit)$/.test(location.pathname)) ? "bg-tint text-accent" : "text-muted hover:bg-paper hover:text-ink"}`
                  }
                >
                  <Icon size={18} className="shrink-0" />
                  <span className={collapsed ? "lg:sr-only" : ""}>{name}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto pt-4">
          <Button onClick={signOut} aria-label="Sign out" className="w-full">
            <LogOut size={17} />
            <span className={collapsed ? "lg:sr-only" : ""}>Sign out</span>
          </Button>
        </div>
      </aside>
      {mobile && (
        <button
          aria-label="Dismiss navigation"
          className="fixed inset-0 z-20 bg-black/55 lg:hidden"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex min-h-15 items-center justify-between gap-2 border-b border-line bg-surface/95 px-3 py-2 backdrop-blur-sm sm:min-h-[69px] sm:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
            <Button
              aria-label="Open navigation"
              aria-expanded={mobile}
              onClick={() => setMobile(!mobile)}
              className="size-11 shrink-0 px-0 lg:hidden"
            >
              <Menu size={19} />
            </Button>
            <div className="min-w-0">
              <p className="truncate font-bold">
                {role === "student"
                  ? state.profile.student
                  : state.adviserAccount?.name || state.profile.adviser}
              </p>
              <p className="truncate text-xs text-muted sm:text-sm">
                {role === "student" ? "Student workspace" : "Adviser · Read only"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Link
              to="/"
              aria-label="Public site"
              title="Public site"
              className={btn({
                variant: "ghost",
                className: "min-w-11 px-0 whitespace-nowrap sm:px-4",
              })}
            >
              <span className="hidden sm:inline">Public site</span>
              <ArrowUpRight size={16} />
            </Link>
            <Theme />
          </div>
        </header>
        <main className="mx-auto max-w-[1500px] p-4 sm:p-7">
          <Outlet />
        </main>
        <footer className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-xs text-muted sm:px-7 sm:text-sm">
          Frontend demonstration · Data remains in this browser.
        </footer>
      </div>
    </div>
  );
}
export function Dashboard() {
  const { state, role } = useStore();
  const [message, setMessage] = useState("");
  const rows = [...state.days].sort((a, b) => b.date.localeCompare(a.date));
  const credited = rows.reduce((total, day) => total + day.credited, 0);
  const logged = rows.reduce((total, day) => total + net(day), 0);
  const target = state.profile.hours * 60;
  const percent = Math.round((credited / target) * 1000) / 10;
  const daysComplete = rows.filter(complete).length;
  const data = [...rows]
    .reverse()
    .reduce<{ label: string; credit: number }[]>(
      (a, d) => [
        ...a,
        { label: pretty(d.date).split(",")[0], credit: (a.at(-1)?.credit ?? 0) + d.credited / 60 },
      ],
      [],
    );
  const weekly = new Map<string, { label: string; Logged: number; Credited: number }>();
  for (const d of [...rows].reverse()) {
    const start = new Date(d.date + "T00:00Z");
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
    const key = start.toISOString().slice(0, 10);
    const value = weekly.get(key) || {
      label: pretty(key).split(",")[0],
      Logged: 0,
      Credited: 0,
    };

    value.Logged += net(d) / 60;
    value.Credited += d.credited / 60;
    weekly.set(key, value);
  }
  const current = rows.find((d) => d.date === today());
  const metrics = [
    { label: "Required hours", value: `${state.profile.hours}h`, icon: ClipboardList },
    { label: "Logged hours", value: duration(logged), icon: Clock3 },
    { label: "Credited hours", value: duration(credited), icon: Activity },
    {
      label: "Remaining hours",
      value: duration(Math.max(0, target - credited)),
      icon: BarChart3,
    },
  ];
  return (
    <>
      <Heading
        title={role === "student" ? "Practicum overview" : "Practicum monitoring"}
        description="Practicum II · Academic Year 2026–2027"
        actions={<ClockActions onSaved={setMessage} />}
      />
      {message && (
        <div className="mb-4">
          <Notice>{message}</Notice>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(({ label, value, icon: MetricIcon }) => {
          return (
            <div key={label} className={`${panel} p-3 sm:p-4`}>
              <div className="flex items-center gap-1.5 text-xs text-muted sm:gap-2 sm:text-sm">
                <MetricIcon size={16} className="shrink-0 text-accent" />
                <span className="truncate">{label}</span>
              </div>
              <p className="mt-1.5 text-lg font-extrabold tracking-tight sm:mt-2 sm:text-2xl">
                {value}
              </p>
            </div>
          );
        })}
      </div>
      <section className={`${panel} my-4 grid gap-4 p-4 xl:grid-cols-[1.5fr_1fr]`}>
        <div>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">Credited progress</h2>
            <strong className="text-green-700 dark:text-green-300">{percent}%</strong>
          </div>
          <progress
            aria-label="Credited practicum completion"
            className="mt-3 h-3 w-full accent-green-700"
            max={100}
            value={Math.min(100, percent)}
          />
          <p className="mt-2 text-muted">Official progress uses reconciled, credited time.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted sm:text-sm">Completed days</p>
            <b>{daysComplete}</b>
          </div>
          <div>
            <p className="text-xs text-muted sm:text-sm">Pending / incomplete</p>
            <b>{rows.filter((d) => !complete(d) || d.status !== "Credited").length}</b>
          </div>
          <div className="col-span-2 flex items-center justify-between gap-2 border-t border-line pt-2.5 sm:col-span-1 sm:block sm:border-t-0 sm:pt-0">
            <p className="text-xs text-muted sm:text-sm">Today · Manila</p>
            <Badge>{current?.status || "Not started"}</Badge>
          </div>
        </div>
      </section>
      <div className="grid gap-4 xl:grid-cols-2">
        <section className={`${panel} min-w-0 p-4`}>
          <h2 className="text-lg font-bold">Cumulative progress</h2>
          <p className="mb-3 text-muted">Credited hours over time</p>
          {data.length ? (
            <div className="h-52 sm:h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    minTickGap={20}
                    tick={{ fill: "var(--muted)", fontSize: 12 }}
                  />
                  <YAxis width={34} tick={{ fill: "var(--muted)", fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--surface)",
                      borderColor: "var(--line)",
                      color: "var(--ink)",
                    }}
                  />
                  <Line
                    name="Credited hours"
                    type="monotone"
                    dataKey="credit"
                    stroke="#24815a"
                    strokeWidth={3}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Notice>No credited progress to chart yet.</Notice>
          )}
        </section>
        <section className={`${panel} min-w-0 p-4`}>
          <h2 className="text-lg font-bold">Weekly hours</h2>
          <p className="mb-3 text-muted">Logged and credited, grouped by Monday</p>
          {weekly.size ? (
            <>
              <div className="h-52 sm:h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[...weekly.values()].slice(-8)}
                    margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                  >
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      minTickGap={14}
                      tick={{ fill: "var(--muted)", fontSize: 12 }}
                    />
                    <YAxis width={34} tick={{ fill: "var(--muted)", fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        background: "var(--surface)",
                        borderColor: "var(--line)",
                        color: "var(--ink)",
                      }}
                    />
                    <Bar dataKey="Logged" fill="#ac522f" isAnimationActive={false} />
                    <Bar dataKey="Credited" fill="#24815a" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-4">
                <span className="before:mr-2 before:inline-block before:size-2.5 before:rounded-sm before:bg-[#ac522f]">
                  Logged
                </span>
                <span className="before:mr-2 before:inline-block before:size-2.5 before:rounded-sm before:bg-[#24815a]">
                  Credited
                </span>
              </div>
            </>
          ) : (
            <Notice>No weekly hours to chart yet.</Notice>
          )}
        </section>
      </div>
      <section className="my-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-lg font-bold">Recent attendance</h2>
          <Link
            className={btn({
              variant: "ghost",
              className: "-mr-2 shrink-0 px-2.5 whitespace-nowrap sm:mr-0 sm:px-4",
            })}
            to="/dashboard/ledger"
          >
            Open ledger <ArrowUpRight size={15} />
          </Link>
        </div>
        <AttendanceTable compact rows={rows.slice(0, 5)} />
      </section>
      {role === "student" && (
        <section className={`${panel} p-4`}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 className="min-w-0 text-base font-bold sm:text-lg">
              Recent administrative activity
            </h2>
            <Link
              className={btn({
                variant: "ghost",
                className: "-mr-2 shrink-0 px-2.5 whitespace-nowrap sm:mr-0 sm:px-4",
              })}
              to="/dashboard/audit"
            >
              View audit log
            </Link>
          </div>
          {state.audit.slice(0, 4).map((e) => (
            <div
              key={e.id}
              className="flex flex-col gap-0.5 border-t border-line py-3 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-2"
            >
              <p className="break-words">{e.summary}</p>
              <p className="shrink-0 text-xs text-muted sm:text-sm">{pretty(e.date)}</p>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LogOut,
  SlidersHorizontal,
  Table2,
} from "lucide-react";
import { Badge, Button, Field, Heading, Notice, btn, field, panel } from "../../components/ui";
import { clock, duration, pretty, today } from "../../lib/dates";
import { Link, useParams } from "../../lib/navigation";
import { useStore } from "../../services/store";
import type { Day } from "../../types/domain";
import { EvidenceThumb, EvidenceViewer } from "../evidence/Evidence";
import { Missing } from "../vlog/Public";
import { ClockForm } from "./Clock";
import { complete, gross, net, statuses } from "./rules";

type ClockActionsProps = {
  day?: Day;
  onSaved: (message: string) => void;
};

type AttendanceTableProps = {
  rows: Day[];
  compact?: boolean;
};

export function ClockActions({ day, onSaved }: ClockActionsProps) {
  const { state, role } = useStore();
  const [mode, setMode] = useState<"in" | "out" | null>(null);

  if (role !== "student") {
    return null;
  }

  const active = day && !day.outAt ? day : state.days.find((d) => !d.outAt && d.inAt);
  const todayRecord = state.days.some((d) => d.date === today());

  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
      <Button
        variant="primary"
        className="w-full sm:w-auto"
        disabled={!!active || todayRecord}
        onClick={() => setMode("in")}
      >
        <Clock3 size={17} /> Time In
      </Button>
      <Button className="w-full sm:w-auto" disabled={!active} onClick={() => setMode("out")}>
        <LogOut size={17} /> Time Out
      </Button>
      {mode && (
        <ClockForm
          mode={mode}
          day={mode === "out" ? active : undefined}
          onSaved={onSaved}
          onClose={() => setMode(null)}
        />
      )}
    </div>
  );
}

export function AttendanceTable({ rows, compact = false }: AttendanceTableProps) {
  const [evidence, setEvidence] = useState<{ day: Day; side: "in" | "out" }>();
  const columns = compact
    ? ["Work date", "Time in", "Time out", "Logged", "Credited", "Status", "Actions"]
    : [
        "Work date",
        "Time in",
        "Time out",
        "Noon break",
        "Noon (min)",
        "Other (min)",
        "Gross",
        "Logged",
        "Credited",
        "Clock-in image",
        "Clock-out image",
        "Status",
        "Actions",
      ];
  if (!rows.length) {
    return <Notice>No attendance records match these filters.</Notice>;
  }

  return (
    <>
      <div className="grid gap-3 md:hidden">
        {rows.map((d) => (
          <article key={d.id} className={`${panel} grid gap-3 p-3.5`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-bold">{pretty(d.date)}</h3>
                <p className="text-xs text-muted">
                  {clock(d.inAt)} – {d.outAt ? clock(d.outAt) : "—"}
                  {d.outAt && pretty(d.outAt) !== pretty(d.date) && (
                    <span className="ml-1">({pretty(d.outAt)})</span>
                  )}
                </p>
              </div>
              <Badge>{d.status}</Badge>
            </div>
            <div
              className={`grid gap-2 rounded-lg bg-paper p-2.5 text-xs ${compact ? "grid-cols-2" : "grid-cols-3"}`}
            >
              <div>
                <p className="text-muted">Logged</p>
                <p className="mt-0.5 text-sm font-bold">{duration(net(d))}</p>
              </div>
              <div>
                <p className="text-muted">Credited</p>
                <p className="mt-0.5 text-sm font-bold">{duration(d.credited)}</p>
              </div>
              {!compact && (
                <div>
                  <p className="text-muted">Breaks</p>
                  <p className="mt-0.5 text-sm font-bold">
                    {d.noon === null ? "—" : `${d.breakMinutes + d.other}m`}
                  </p>
                </div>
              )}
            </div>
            {(() => {
              const hasEvidence = !compact && Boolean(d.inImage?.key || d.outImage?.key);
              return (
                <div className="flex items-center justify-between gap-2">
                  {hasEvidence && (
                    <div className="flex items-center gap-2">
                      {(["in", "out"] as const).map((side) => {
                        const key = (side === "in" ? d.inImage : d.outImage)?.key;
                        if (!key) {
                          return null;
                        }
                        return (
                          <EvidenceThumb
                            key={side}
                            evidenceKey={key}
                            label={`View clock-${side} evidence for ${d.date}`}
                            onClick={() => setEvidence({ day: d, side })}
                          />
                        );
                      })}
                    </div>
                  )}
                  <Link
                    to={`/dashboard/ledger/${d.id}`}
                    className={btn({
                      variant: "outline",
                      className: `min-h-11 px-3.5 whitespace-nowrap ${hasEvidence ? "" : "w-full"}`,
                    })}
                  >
                    Details <ArrowRight size={15} />
                  </Link>
                </div>
              );
            })()}
          </article>
        ))}
      </div>
      <div
        className={`${panel} hidden overflow-x-auto md:block`}
        aria-label="Scrollable attendance table"
      >
        <table className="w-full border-collapse text-left">
          <thead className="bg-paper">
            <tr>
              {columns.map((c) => (
                <th key={c} scope="col" className="px-3 py-3 whitespace-nowrap">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr
                key={d.id}
                className="border-t border-line [&>td]:px-3 [&>td]:py-2 [&>td]:whitespace-nowrap"
              >
                <td className="font-semibold">{pretty(d.date)}</td>
                <td>{clock(d.inAt)}</td>
                <td>
                  {clock(d.outAt)}
                  {d.outAt && pretty(d.outAt) !== pretty(d.date) && (
                    <span className="block text-muted">{pretty(d.outAt)}</span>
                  )}
                </td>
                {!compact && (
                  <>
                    <td>{d.noon === null ? "—" : d.noon ? "Yes" : "No"}</td>
                    <td>{d.breakMinutes}</td>
                    <td>{d.other}</td>
                    <td>{duration(gross(d))}</td>
                  </>
                )}
                <td>{duration(net(d))}</td>
                <td>{duration(d.credited)}</td>
                {!compact &&
                  (["in", "out"] as const).map((side) => (
                    <td key={side}>
                      <EvidenceThumb
                        evidenceKey={(side === "in" ? d.inImage : d.outImage)?.key}
                        label={`View clock-${side} evidence for ${d.date}`}
                        onClick={() => setEvidence({ day: d, side })}
                      />
                    </td>
                  ))}
                <td>
                  <Badge>{d.status}</Badge>
                </td>
                <td>
                  <Link to={`/dashboard/ledger/${d.id}`} className={btn({ variant: "ghost" })}>
                    Details
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {evidence && <EvidenceViewer {...evidence} onClose={() => setEvidence(undefined)} />}
    </>
  );
}
function Calendar({
  rows,
  month,
  setMonth,
}: {
  rows: Day[];
  month: string;
  setMonth: (s: string) => void;
}) {
  const [year, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(year, m, 0)).getUTCDate();

  function move(offset: number): void {
    const nextMonth = new Date(Date.UTC(year, m - 1 + offset, 1));

    setMonth(nextMonth.toISOString().slice(0, 7));
  }

  return (
    <section className={`${panel} p-3 sm:p-5`}>
      <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
        <Button
          aria-label="Previous month"
          className="size-11 shrink-0 px-0 sm:w-auto sm:px-4"
          onClick={() => move(-1)}
        >
          <ChevronLeft size={18} />
          <span className="hidden sm:inline">Previous month</span>
        </Button>
        <h2 className="min-w-0 truncate text-center font-bold">
          {new Intl.DateTimeFormat("en", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(new Date(Date.UTC(year, m - 1, 1)))}
        </h2>
        <Button
          aria-label="Next month"
          className="size-11 shrink-0 px-0 sm:w-auto sm:px-4"
          onClick={() => move(1)}
        >
          <span className="hidden sm:inline">Next month</span>
          <ChevronRight size={18} />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((x) => (
          <span
            key={x}
            className="py-1.5 text-center text-xs font-semibold text-muted sm:py-2 sm:text-sm"
          >
            <span className="sm:hidden">{x.slice(0, 2)}</span>
            <span className="hidden sm:inline">{x}</span>
          </span>
        ))}
        {Array.from({ length: first }, (_, i) => (
          <span key={`sp-${i}`} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, "0")}`;
          const day = rows.find((row) => row.date === date);

          return day ? (
            <Link
              key={date}
              to={`/dashboard/ledger/${day.id}`}
              title={`${pretty(date)}: ${day.status}`}
              aria-label={`${pretty(date)}: ${day.status}`}
              className="grid min-h-11 content-center gap-1 rounded-lg border border-line bg-tint p-1 text-center font-bold text-accent sm:min-h-20"
            >
              {i + 1}
              <span className="hidden text-xs sm:block">{duration(day.credited)}</span>
            </Link>
          ) : (
            <span
              key={date}
              className="grid min-h-11 place-items-center rounded-lg border border-line text-muted sm:min-h-20"
              title="Not started"
            >
              {i + 1}
            </span>
          );
        })}
      </div>
    </section>
  );
}

export function Ledger() {
  const { state, role } = useStore();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [month, setMonth] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState("new");
  const [calendar, setCalendar] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState("");
  const activeFilterCount =
    Number(Boolean(status)) +
    Number(Boolean(month)) +
    Number(Boolean(from)) +
    Number(Boolean(to)) +
    Number(sort !== "new");
  const rows = state.days
    .filter(
      (d) =>
        (!from || d.date >= from) &&
        (!to || d.date <= to) &&
        (!month || d.date.startsWith(month)) &&
        (!status || d.status === status) &&
        `${d.date} ${pretty(d.date)} ${d.status} ${d.reference ?? ""}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "old"
        ? a.date.localeCompare(b.date)
        : sort === "credit"
          ? b.credited - a.credited
          : b.date.localeCompare(a.date),
    );
  const pages = Math.max(1, Math.ceil(rows.length / 8));
  const actual = Math.min(pages, page);
  return (
    <>
      <Heading
        title="Attendance ledger"
        description={
          role === "adviser"
            ? "Read-only attendance, evidence, and credited hours."
            : "Review daily time records, breaks, evidence, and credited hours."
        }
        actions={<ClockActions onSaved={setMessage} />}
      />
      {message && (
        <div className="mb-4">
          <Notice>{message}</Notice>
        </div>
      )}
      <div className={`${panel} mb-4 grid gap-3 p-3.5 sm:grid-cols-2 sm:p-4 xl:grid-cols-3`}>
        <div className="flex items-end gap-2 sm:contents">
          <div className="min-w-0 flex-1">
            <Field label="Search records">
              <input
                className={field}
                value={query}
                placeholder="Date, status, reference…"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
              />
            </Field>
          </div>
          <Button
            className={`shrink-0 px-3 sm:hidden ${filtersOpen || activeFilterCount > 0 ? "border-accent/40 bg-tint text-accent" : ""}`}
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal size={16} />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </Button>
        </div>
        <div className={`${filtersOpen ? "grid" : "hidden"} gap-3 sm:contents`}>
          <Field label="Status">
            <select
              className={field}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Month">
            <input
              type="month"
              className={field}
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="From date">
            <input
              type="date"
              className={field}
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="To date">
            <input
              type="date"
              className={field}
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </Field>
          <Field label="Sort by">
            <select className={field} value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
              <option value="credit">Most credited hours</option>
            </select>
          </Field>
        </div>
      </div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex items-center justify-between gap-2">
          <p className="text-muted">
            {rows.length} {rows.length === 1 ? "record" : "records"}
          </p>
          <Button
            className="min-h-11 px-3 sm:hidden"
            onClick={() => {
              setQuery("");
              setStatus("");
              setMonth("");
              setFrom("");
              setTo("");
              setSort("new");
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button aria-pressed={!calendar} onClick={() => setCalendar(false)}>
            <Table2 size={16} /> Table
          </Button>
          <Button aria-pressed={calendar} onClick={() => setCalendar(true)}>
            <CalendarDays size={16} /> Calendar
          </Button>
          <Button
            className="hidden sm:inline-flex"
            onClick={() => {
              setQuery("");
              setStatus("");
              setMonth("");
              setFrom("");
              setTo("");
              setSort("new");
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        </div>
      </div>
      {from && to && from > to ? (
        <Notice>The end date must be on or after the start date.</Notice>
      ) : calendar ? (
        <Calendar rows={rows} month={month || today().slice(0, 7)} setMonth={setMonth} />
      ) : (
        <>
          <AttendanceTable rows={rows.slice((actual - 1) * 8, actual * 8)} />
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-between gap-2 sm:justify-start sm:gap-3">
              <Button disabled={actual <= 1} onClick={() => setPage(actual - 1)}>
                Previous
              </Button>
              <span className="text-center text-sm text-muted">
                Page {actual} of {pages}
              </span>
              <Button disabled={actual >= pages} onClick={() => setPage(actual + 1)}>
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
export function DayDetail() {
  const { id } = useParams();
  const { state, role } = useStore();
  const day = state.days.find((d) => d.id === id);
  const [mode, setMode] = useState<"correct" | "credit" | "out">();
  const [side, setSide] = useState<"in" | "out">();
  const [message, setMessage] = useState("");

  if (!day) {
    return <Missing />;
  }

  const facts = [
    ["Time in", `${pretty(day.inAt)} · ${clock(day.inAt)}`],
    ["Time out", day.outAt ? `${pretty(day.outAt)} · ${clock(day.outAt)}` : "Not recorded"],
    [
      "Noon break",
      day.noon === null
        ? "Not recorded"
        : day.noon
          ? `Yes · ${day.breakMinutes} min`
          : "No · 0 min",
    ],
    ["Other unpaid breaks", `${day.other} min`],
    ["Gross duration", duration(gross(day))],
    ["Net logged", duration(net(day))],
    ["Credited", duration(day.credited)],
    ["Reconciliation reference", day.reference || "Not recorded"],
  ];
  return (
    <>
      <Link
        to="/dashboard/ledger"
        className={`${btn({ variant: "ghost", className: "-ml-2 px-2 sm:ml-0 sm:px-4" })} mb-3`}
      >
        ← Back to ledger
      </Link>
      <Heading
        title={pretty(day.date)}
        description="Attendance record · Asia/Manila"
        actions={<Badge>{day.status}</Badge>}
      />
      {message && (
        <div className="mb-4">
          <Notice>{message}</Notice>
        </div>
      )}
      <dl
        className={`${panel} my-4 grid grid-cols-2 gap-x-4 gap-y-3.5 p-4 sm:gap-4 sm:p-5 lg:grid-cols-3`}
      >
        {facts.map(([k, v]) => (
          <div
            key={k}
            className={k === "Reconciliation reference" ? "col-span-2 lg:col-span-1" : ""}
          >
            <dt className="text-xs text-muted sm:text-sm">{k}</dt>
            <dd className="mt-1 font-bold break-words">{v}</dd>
          </div>
        ))}
      </dl>
      <div className={`${panel} mb-4 p-4 sm:p-5`}>
        <h2 className="mb-3 text-lg font-bold">Clock evidence</h2>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button onClick={() => setSide("in")}>Clock-in evidence</Button>
          <Button onClick={() => setSide("out")}>Clock-out evidence</Button>
        </div>
      </div>
      {role === "student" && (
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          {!day.outAt && (
            <Button variant="primary" onClick={() => setMode("out")}>
              Time Out
            </Button>
          )}
          <Button onClick={() => setMode("correct")}>Correct record</Button>
          {complete(day) && <Button onClick={() => setMode("credit")}>Reconcile credit</Button>}
        </div>
      )}
      {mode && (
        <ClockForm day={day} mode={mode} onSaved={setMessage} onClose={() => setMode(undefined)} />
      )}{" "}
      {side && <EvidenceViewer day={day} side={side} onClose={() => setSide(undefined)} />}
    </>
  );
}

import { useState } from "react";
import { CalendarDays, Clock3, LogOut, Table2 } from "lucide-react";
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
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" disabled={!!active || todayRecord} onClick={() => setMode("in")}>
        <Clock3 size={17} /> Time In
      </Button>
      <Button disabled={!active} onClick={() => setMode("out")}>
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
    <div className={`${panel} overflow-x-auto`} aria-label="Scrollable attendance table">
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
      {evidence && <EvidenceViewer {...evidence} onClose={() => setEvidence(undefined)} />}
    </div>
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
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Button onClick={() => move(-1)}>Previous month</Button>
        <h2 className="font-bold">
          {new Intl.DateTimeFormat("en", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(new Date(Date.UTC(year, m - 1, 1)))}
        </h2>
        <Button onClick={() => move(1)}>Next month</Button>
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((x) => (
          <span key={x} className="py-2 text-center font-semibold text-muted">
            {x}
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
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState("");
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
      <div className={`${panel} mb-4 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3`}>
        <Field label="Search records">
          <input
            className={field}
            value={query}
            placeholder="Search date, status, reference…"
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </Field>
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
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted">{rows.length} records</p>
        <div className="flex flex-wrap gap-2">
          <Button aria-pressed={!calendar} onClick={() => setCalendar(false)}>
            <Table2 size={16} /> Table
          </Button>
          <Button aria-pressed={calendar} onClick={() => setCalendar(true)}>
            <CalendarDays size={16} /> Calendar
          </Button>
          <Button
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
            <div className="mt-4 flex items-center gap-3">
              <Button disabled={actual <= 1} onClick={() => setPage(actual - 1)}>
                Previous
              </Button>
              <span>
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
      <Link to="/dashboard/ledger" className={`${btn({ variant: "ghost" })} mb-3`}>
        ← Back to ledger
      </Link>
      <Heading
        title={pretty(day.date)}
        description="Attendance record · Asia/Manila"
        actions={<Badge>{day.status}</Badge>}
      />
      {message && <Notice>{message}</Notice>}
      <dl className={`${panel} my-4 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3`}>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted">{k}</dt>
            <dd className="mt-1 font-bold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className={`${panel} mb-4 p-5`}>
        <h2 className="mb-3 text-lg font-bold">Clock evidence</h2>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setSide("in")}>Clock-in evidence</Button>
          <Button onClick={() => setSide("out")}>Clock-out evidence</Button>
        </div>
      </div>
      {role === "student" && (
        <div className="flex flex-wrap gap-2">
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

import { useState } from "react";
import { Field, Heading, Notice, field, panel } from "../../components/ui";
import { pretty, clock } from "../../lib/dates";
import { useStore } from "../../services/store";
export default function Audit() {
  const { state } = useStore();
  const [query, setQuery] = useState(""),
    [type, setType] = useState("");
  const events = state.audit.filter(
    (a) =>
      (!type || a.entity === type) &&
      `${a.actor} ${a.action} ${a.record} ${a.summary} ${a.reason ?? ""} ${a.date}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <Heading
        title="Audit log"
        description="Browser-local administrative history, including attendance corrections."
      />
      <div className={`${panel} mb-4 grid gap-3 p-4 sm:grid-cols-2`}>
        <Field label="Search events">
          <input className={field} value={query} onChange={(e) => setQuery(e.target.value)} />
        </Field>
        <Field label="Entity type">
          <select className={field} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All types</option>
            {[...new Set(state.audit.map((a) => a.entity))].sort().map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
      </div>
      {!events.length ? (
        <Notice>No events match the filters.</Notice>
      ) : (
        <div className={`${panel} divide-y divide-line`}>
          {events.map((e) => (
            <details key={e.id} className="p-4">
              <summary className="min-h-11 cursor-pointer py-2 font-bold">
                {e.action} · {e.entity} · {e.record}
                <span className="ml-2 font-normal text-muted">
                  {pretty(e.date)} {clock(e.date)}
                </span>
              </summary>
              <p>{e.summary}</p>
              <p className="mt-1 text-muted">Actor: {e.actor} · Asia/Manila</p>
              {e.reason && <p className="mt-2">Reason: {e.reason}</p>}
              {(e.before !== undefined || e.after !== undefined) && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["Previous", e.before],
                      ["Updated", e.after],
                    ] as const
                  ).map(([label, data]) => (
                    <div className="min-w-0 rounded-lg bg-paper p-3" key={label}>
                      <b>{label}</b>
                      <pre className="mt-2 text-sm break-all whitespace-pre-wrap">
                        {data === undefined
                          ? "—"
                          : JSON.stringify(
                              data,
                              (_, v) =>
                                typeof v === "string" && v.startsWith("data:image")
                                  ? "[embedded image]"
                                  : v,
                              2,
                            )}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </details>
          ))}
        </div>
      )}
    </>
  );
}

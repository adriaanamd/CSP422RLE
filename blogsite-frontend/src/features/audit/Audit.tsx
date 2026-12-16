import { useState } from "react";
import { Field, Heading, Notice, field, panel } from "../../components/ui";
import { clock, pretty } from "../../lib/dates";
import { useStore } from "../../services/store";

function serializeAuditValue(value: unknown): string {
  if (value === undefined) {
    return "—";
  }

  return JSON.stringify(
    value,
    (_, nestedValue) =>
      typeof nestedValue === "string" && nestedValue.startsWith("data:image")
        ? "[embedded image]"
        : nestedValue,
    2,
  );
}

export default function Audit() {
  const { state } = useStore();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const normalizedQuery = query.toLowerCase();

  const events = state.audit.filter((event) => {
    const matchesType = !type || event.entity === type;
    const searchableText = `${event.actor} ${event.action} ${event.record} ${event.summary} ${event.reason ?? ""} ${event.date}`;
    const matchesQuery = searchableText.toLowerCase().includes(normalizedQuery);

    return matchesType && matchesQuery;
  });

  const entityTypes = [...new Set(state.audit.map((event) => event.entity))].sort();

  return (
    <>
      <Heading
        title="Audit log"
        description="Browser-local administrative history, including attendance corrections."
      />

      <div className={`${panel} mb-4 grid gap-3 p-4 sm:grid-cols-2`}>
        <Field label="Search events">
          <input
            className={field}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </Field>

        <Field label="Entity type">
          <select className={field} value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">All types</option>
            {entityTypes.map((entityType) => (
              <option key={entityType}>{entityType}</option>
            ))}
          </select>
        </Field>
      </div>

      {!events.length ? (
        <Notice>No events match the filters.</Notice>
      ) : (
        <div className={`${panel} divide-y divide-line`}>
          {events.map((event) => (
            <details key={event.id} className="p-4">
              <summary className="min-h-11 cursor-pointer py-2 font-bold">
                {event.action} · {event.entity} · {event.record}
                <span className="ml-2 font-normal text-muted">
                  {pretty(event.date)} {clock(event.date)}
                </span>
              </summary>

              <p>{event.summary}</p>
              <p className="mt-1 text-muted">Actor: {event.actor} · Asia/Manila</p>

              {event.reason && <p className="mt-2">Reason: {event.reason}</p>}

              {(event.before !== undefined || event.after !== undefined) && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["Previous", event.before],
                      ["Updated", event.after],
                    ] as const
                  ).map(([label, value]) => (
                    <div className="min-w-0 rounded-lg bg-paper p-3" key={label}>
                      <b>{label}</b>
                      <pre className="mt-2 break-all whitespace-pre-wrap text-sm">
                        {serializeAuditValue(value)}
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

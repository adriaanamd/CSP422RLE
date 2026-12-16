import { useEffect, useState } from "react";
import { Button, Field, Modal, Notice, field } from "../../components/ui";
import { clock, duration, localValue, pretty, toUTC } from "../../lib/dates";
import { useStore } from "../../services/store";
import { evidenceStorage } from "../../services/evidence";
import type { Day, Evidence } from "../../types/domain";
import { EvidencePicker } from "../evidence/Evidence";
import { creditLimit, gross, net, validateDay } from "./rules";
type Mode = "in" | "out" | "correct" | "credit";
export function ClockForm({
  mode,
  day,
  onClose,
  onSaved,
}: {
  mode: Mode;
  day?: Day;
  onClose: () => void;
  onSaved: (s: string) => void;
}) {
  const { state, update } = useStore();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const [inValue, setIn] = useState(day ? localValue(new Date(day.inAt)) : localValue());
  const [outValue, setOut] = useState(day?.outAt ? localValue(new Date(day.outAt)) : localValue());
  const [noon, setNoon] = useState<"yes" | "no" | "">(
    day?.noon === true ? "yes" : day?.noon === false ? "no" : "",
  );
  const [breakMinutes, setBreak] = useState(
    day?.noon ? day.breakMinutes : state.profile.breakDefault,
  );
  const [other, setOther] = useState(day?.other ?? 0);
  const [reason, setReason] = useState(""),
    [reference, setReference] = useState("");
  const [credited, setCredited] = useState(day ? creditLimit(day, state.profile) : 0);
  const [blob, setBlob] = useState<Blob>(),
    [replacementOut, setReplacementOut] = useState<Blob>();
  const [busy, setBusy] = useState(false),
    [secondBusy, setSecondBusy] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const [clearOut, setClearOut] = useState(!day?.outAt);
  const incomplete = mode === "correct" && clearOut;
  const titles = {
    in: "Time In",
    out: "Time Out",
    correct: "Correct attendance",
    credit: "Reconcile credited hours",
  };
  function draft(): Day {
    const inAt =
      mode === "in" ? toUTC(localValue()) : mode === "correct" ? toUTC(inValue) : day!.inAt;
    const outAt = mode === "out" || (mode === "correct" && !incomplete) ? toUTC(outValue) : "";
    return {
      ...day,
      id: day?.id || crypto.randomUUID(),
      date: localValue(new Date(inAt)).slice(0, 10),
      inAt,
      outAt,
      noon: outAt && noon ? noon === "yes" : null,
      breakMinutes: outAt && noon === "yes" ? breakMinutes : 0,
      other: outAt ? other : 0,
      credited: 0,
      reference: "",
      status:
        mode === "in"
          ? "Clocked in"
          : mode === "out"
            ? "Pending reconciliation"
            : incomplete
              ? "Incomplete"
              : "Corrected",
    };
  }
  let preview: Day | undefined;
  try {
    preview = draft();
  } catch {
    /* invalid date while editing */
  }
  async function save() {
    if (saving) return;
    setError("");
    setSaving(true);
    const saved: Evidence[] = [];
    try {
      if (mode === "credit" && day) {
        if (reference.trim().length < 3)
          throw Error("Enter the external reconciliation reference (at least 3 characters).");
        if (!day.outAt || day.noon === null || day.status === "Incomplete")
          throw Error("Complete the record before reconciling credit.");
        if (
          !Number.isInteger(credited) ||
          credited < 0 ||
          credited > creditLimit(day, state.profile)
        )
          throw Error("Credited minutes must be within the policy limit.");
        const next: Day = { ...day, credited, reference: reference.trim(), status: "Credited" };
        update((s) => ({ ...s, days: s.days.map((d) => (d.id === day.id ? next : d)) }), {
          action: "Reconciled",
          entity: "Attendance",
          record: day.date,
          summary: `Recorded ${duration(credited)} of credit against ${reference.trim()}.`,
          before: day,
          after: next,
        });
      } else {
        const next = draft();
        if (mode === "correct" && reason.trim().length < 5)
          throw Error("Enter a correction reason of at least 5 characters.");
        if ((mode === "in" || mode === "out") && !blob)
          throw Error("Valid clock evidence is required before confirming.");
        validateDay(next, state.days);
        if (blob) {
          const isOut = mode === "out";
          const meta = await evidenceStorage.save(
            blob,
            isOut ? next.outAt : next.inAt,
            ((isOut ? day?.outImage : day?.inImage)?.revision ?? 0) + 1,
          );
          saved.push(meta);
          if (isOut) next.outImage = meta;
          else next.inImage = meta;
        }
        if (replacementOut && next.outAt) {
          const meta = await evidenceStorage.save(
            replacementOut,
            next.outAt,
            (day?.outImage?.revision ?? 0) + 1,
          );
          saved.push(meta);
          next.outImage = meta;
        }
        if (!next.outAt) delete next.outImage;
        update(
          (s) => {
            validateDay(next, s.days);
            if (day && JSON.stringify(s.days.find((d) => d.id === day.id)) !== JSON.stringify(day))
              throw Error("This record changed. Reopen it and try again.");
            return { ...s, days: [next, ...s.days.filter((d) => d.id !== next.id)] };
          },
          {
            action: mode === "correct" ? "Corrected" : titles[mode],
            entity: "Attendance",
            record: next.date,
            summary:
              mode === "correct"
                ? "Updated attendance and cleared previously recorded credit."
                : `Recorded ${titles[mode].toLowerCase()} with local evidence.`,
            reason: reason.trim() || undefined,
            before: day,
            after: next,
          },
        );
      }
      onSaved(`${titles[mode]} saved.`);
      onClose();
    } catch (e) {
      await Promise.allSettled(saved.map((x) => evidenceStorage.remove(x.key)));
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal title={titles[mode]} open onOpenChange={(v) => !v && !saving && onClose()}>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <p className="text-muted">
          {pretty(now.toISOString())} · {clock(now.toISOString())} · Asia/Manila
        </p>
        {mode === "correct" && (
          <>
            <Field label="Reported time in (Manila)">
              <input
                className={field}
                type="datetime-local"
                required
                value={inValue}
                onChange={(e) => setIn(e.target.value)}
              />
            </Field>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={clearOut}
                onChange={(e) => setClearOut(e.target.checked)}
              />{" "}
              Save as incomplete (no confirmed time out)
            </label>
            <Field label="Correction reason">
              <textarea
                className={field}
                required
                minLength={5}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <p className="text-muted">
              Replacing evidence is optional for a correction. Prior versions are retained in audit
              history; credit must be reconciled again.
            </p>
          </>
        )}
        {mode === "out" && day && (
          <p>
            Time in:{" "}
            <strong>
              {pretty(day.inAt)} at {clock(day.inAt)}
            </strong>
          </p>
        )}
        {(mode === "out" || (mode === "correct" && !incomplete)) && (
          <>
            <Field label="Reported time out (Manila)">
              <input
                className={field}
                type="datetime-local"
                required
                value={outValue}
                onChange={(e) => setOut(e.target.value)}
              />
            </Field>
            <fieldset>
              <legend className="font-semibold">Was a noon break taken?</legend>
              <div className="flex gap-4">
                {(["yes", "no"] as const).map((v) => (
                  <label key={v} className="flex min-h-11 items-center gap-2">
                    <input
                      type="radio"
                      name="noon"
                      value={v}
                      checked={noon === v}
                      onChange={() => {
                        setNoon(v);
                        if (v === "yes" && noon !== "yes") setBreak(state.profile.breakDefault);
                      }}
                    />
                    {v === "yes" ? "Yes" : "No"}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2">
              {noon === "yes" && (
                <Field label="Noon break (minutes)">
                  <input
                    type="number"
                    min="0"
                    className={field}
                    value={breakMinutes}
                    onChange={(e) => setBreak(e.target.valueAsNumber)}
                  />
                </Field>
              )}
              <Field label="Other unpaid breaks (minutes)">
                <input
                  type="number"
                  min="0"
                  className={field}
                  value={other}
                  onChange={(e) => setOther(e.target.valueAsNumber)}
                />
              </Field>
            </div>
            {preview && (
              <div className="grid gap-2 rounded-lg bg-tint p-3 sm:grid-cols-3">
                <p>
                  Gross <b>{duration(gross(preview))}</b>
                </p>
                <p>
                  Deductions <b>{duration(preview.breakMinutes + preview.other || 0)}</b>
                </p>
                <p>
                  Net logged <b>{duration(net(preview) || 0)}</b>
                </p>
              </div>
            )}
          </>
        )}
        {mode === "credit" && day ? (
          <>
            <Notice>
              Record credit based on an external signed record. This is not adviser approval. Policy
              limit: {duration(creditLimit(day, state.profile))}.
            </Notice>
            <Field label="Credited minutes">
              <input
                className={field}
                type="number"
                min="0"
                max={creditLimit(day, state.profile)}
                value={credited}
                onChange={(e) => setCredited(e.target.valueAsNumber)}
              />
            </Field>
            <Field label="External reconciliation reference">
              <input
                className={field}
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </Field>
          </>
        ) : (
          <EvidencePicker value={blob} onChange={setBlob} onBusy={setBusy} />
        )}
        {mode === "correct" && !incomplete && (
          <details>
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">
              Replace clock-out evidence
            </summary>
            <EvidencePicker
              value={replacementOut}
              onChange={setReplacementOut}
              onBusy={setSecondBusy}
            />
          </details>
        )}
        {error && <Notice>{error}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving || busy || secondBusy}>
            {saving ? "Saving…" : `Confirm ${titles[mode].toLowerCase()}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

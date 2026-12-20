import { useEffect, useState } from "react";
import { Button, Field, Modal, Notice, field } from "../../components/ui";
import { clock, duration, localValue, pretty, toUTC } from "../../lib/dates";
import { backendApi } from "../../services/api";
import { evidenceStorage } from "../../services/evidence";
import { useStore } from "../../services/store";
import type { Day, Evidence } from "../../types/domain";
import { EvidencePicker } from "../evidence/Evidence";
import { creditLimit, gross, net, validateDay } from "./rules";

type Mode = "in" | "out" | "correct" | "credit";

type ClockFormProps = {
  mode: Mode;
  day?: Day;
  onClose: () => void;
  onSaved: (message: string) => void;
};

const titles: Record<Mode, string> = {
  in: "Time In",
  out: "Time Out",
  correct: "Correct attendance",
  credit: "Reconcile credited hours",
};

export function ClockForm({ mode, day, onClose, onSaved }: ClockFormProps) {
  const { state, mutateState } = useStore();
  const [now, setNow] = useState(() => new Date());
  const [inValue, setIn] = useState(day ? localValue(new Date(day.inAt)) : localValue());
  const [outValue, setOut] = useState(day?.outAt ? localValue(new Date(day.outAt)) : localValue());
  const [noon, setNoon] = useState<"yes" | "no" | "">(
    day?.noon === true ? "yes" : day?.noon === false ? "no" : "",
  );
  const [breakMinutes, setBreak] = useState(
    day?.noon ? day.breakMinutes : state.profile.breakDefault,
  );
  const [other, setOther] = useState(day?.other ?? 0);
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [credited, setCredited] = useState(day ? creditLimit(day, state.profile) : 0);
  const [blob, setBlob] = useState<Blob>();
  const [replacementOut, setReplacementOut] = useState<Blob>();
  const [busy, setBusy] = useState(false);
  const [secondBusy, setSecondBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [clearOut, setClearOut] = useState(!day?.outAt);

  const incomplete = mode === "correct" && clearOut;

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);

    return () => clearInterval(interval);
  }, []);

  function createDraft(): Day {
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
    preview = createDraft();
  } catch {
    // Invalid date values are expected while a user is editing the form.
  }

  function validateCredit(): void {
    if (!day) {
      return;
    }

    if (reference.trim().length < 3) {
      throw Error("Enter the external reconciliation reference (at least 3 characters).");
    }

    if (!day.outAt || day.noon === null || day.status === "Incomplete") {
      throw Error("Complete the record before reconciling credit.");
    }

    const limit = creditLimit(day, state.profile);

    if (!Number.isInteger(credited) || credited < 0 || credited > limit) {
      throw Error("Credited minutes must be within the policy limit.");
    }
  }

  async function saveCredit(): Promise<void> {
    if (!day) {
      return;
    }

    validateCredit();

    const res = await backendApi.attendance.reconcile({
      dayId: day.id,
      expectedVersion: day.version ?? 1,
      credited,
      reference: reference.trim(),
    });

    mutateState((current) => ({
      ...current,
      days: current.days.map((currentDay) => (currentDay.id === day.id ? res.day : currentDay)),
      audit: [res.auditEvent, ...current.audit],
    }));
  }

  async function saveAttendance(savedEvidence: Evidence[]): Promise<void> {
    const next = createDraft();

    if (mode === "correct" && reason.trim().length < 5) {
      throw Error("Enter a correction reason of at least 5 characters.");
    }

    if ((mode === "in" || mode === "out") && !blob) {
      throw Error("Valid clock evidence is required before confirming.");
    }

    validateDay(next, state.days);

    let uploadedIn: Evidence | undefined;
    let uploadedOut: Evidence | undefined;

    if (blob) {
      const isOut = mode === "out";
      const evidence = await evidenceStorage.save(
        blob,
        isOut ? next.outAt : next.inAt,
        ((isOut ? day?.outImage : day?.inImage)?.revision ?? 0) + 1,
      );

      savedEvidence.push(evidence);
      if (isOut) {
        uploadedOut = evidence;
      } else {
        uploadedIn = evidence;
      }
    }

    if (replacementOut && next.outAt) {
      const evidence = await evidenceStorage.save(
        replacementOut,
        next.outAt,
        (day?.outImage?.revision ?? 0) + 1,
      );

      savedEvidence.push(evidence);
      uploadedOut = evidence;
    }

    const res =
      mode === "in"
        ? await backendApi.attendance.clockIn(uploadedIn!, next.inAt)
        : mode === "out"
          ? await backendApi.attendance.clockOut({
              dayId: day!.id,
              expectedVersion: day!.version ?? 1,
              outAt: next.outAt,
              noon: next.noon === true,
              breakMinutes: next.breakMinutes,
              other: next.other,
              outImage: uploadedOut!,
            })
          : await backendApi.attendance.correct({
              dayId: day!.id,
              expectedVersion: day!.version ?? 1,
              inAt: next.inAt,
              outAt: next.outAt,
              incomplete,
              noon: next.noon,
              breakMinutes: next.breakMinutes,
              other: next.other,
              reason: reason.trim(),
              inImage: uploadedIn,
              outImage: uploadedOut,
            });

    mutateState((current) => ({
      ...current,
      days: [res.day, ...current.days.filter((currentDay) => currentDay.id !== res.day.id)],
      audit: [res.auditEvent, ...current.audit],
    }));
  }

  async function save(): Promise<void> {
    if (saving) {
      return;
    }

    setError("");
    setSaving(true);
    const savedEvidence: Evidence[] = [];

    try {
      if (mode === "credit") {
        await saveCredit();
      } else {
        await saveAttendance(savedEvidence);
      }

      onSaved(`${titles[mode]} saved.`);
      onClose();
    } catch (cause) {
      await Promise.allSettled(
        savedEvidence.map((evidence) => evidenceStorage.remove(evidence.key)),
      );
      setError(cause instanceof Error ? cause.message : "Attendance could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={titles[mode]} open onOpenChange={(open) => !open && !saving && onClose()}>
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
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
                onChange={(event) => setIn(event.target.value)}
              />
            </Field>

            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={clearOut}
                onChange={(event) => setClearOut(event.target.checked)}
              />{" "}
              Save as incomplete (no confirmed time out)
            </label>

            <Field label="Correction reason">
              <textarea
                className={field}
                required
                minLength={5}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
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
                onChange={(event) => setOut(event.target.value)}
              />
            </Field>

            <fieldset>
              <legend className="mb-1.5 font-semibold">Was a noon break taken?</legend>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-3">
                {(["yes", "no"] as const).map((value) => (
                  <label
                    key={value}
                    className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 font-semibold ${noon === value ? "border-accent bg-tint text-accent" : "border-line bg-surface"}`}
                  >
                    <input
                      type="radio"
                      name="noon"
                      value={value}
                      checked={noon === value}
                      onChange={() => {
                        setNoon(value);

                        if (value === "yes" && noon !== "yes") {
                          setBreak(state.profile.breakDefault);
                        }
                      }}
                    />
                    {value === "yes" ? "Yes" : "No"}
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
                    onChange={(event) => setBreak(event.target.valueAsNumber)}
                  />
                </Field>
              )}

              <Field label="Other unpaid breaks (minutes)">
                <input
                  type="number"
                  min="0"
                  className={field}
                  value={other}
                  onChange={(event) => setOther(event.target.valueAsNumber)}
                />
              </Field>
            </div>

            {preview && (
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-tint p-3 text-center text-xs sm:text-left sm:text-sm">
                <p>
                  <span className="block text-muted sm:inline">Gross </span>
                  <b>{duration(gross(preview))}</b>
                </p>
                <p>
                  <span className="block text-muted sm:inline">Deductions </span>
                  <b>{duration(preview.breakMinutes + preview.other || 0)}</b>
                </p>
                <p>
                  <span className="block text-muted sm:inline">Net logged </span>
                  <b>{duration(net(preview) || 0)}</b>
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
                onChange={(event) => setCredited(event.target.valueAsNumber)}
              />
            </Field>

            <Field label="External reconciliation reference">
              <input
                className={field}
                required
                value={reference}
                onChange={(event) => setReference(event.target.value)}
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

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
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

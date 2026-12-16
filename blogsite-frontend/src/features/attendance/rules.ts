import type { Day, Profile } from "../../types/domain";
import { localValue } from "../../lib/dates";
export const gross = (d: Pick<Day, "inAt" | "outAt">) =>
  d.inAt && d.outAt
    ? Math.max(0, Math.round((Date.parse(d.outAt) - Date.parse(d.inAt)) / 60000))
    : 0;
export const net = (d: Day) => Math.max(0, gross(d) - d.breakMinutes - d.other);
export const complete = (d: Day) =>
  !!d.inAt && !!d.outAt && d.noon !== null && d.status !== "Incomplete";
export function validateDay(d: Day, others: Day[]) {
  const start = Date.parse(d.inAt),
    end = d.outAt ? Date.parse(d.outAt) : Infinity;
  if (!Number.isFinite(start) || d.date !== localValue(new Date(start)).slice(0, 10))
    throw Error("Time in must match the Manila work date.");
  if (start > Date.now() + 60000 || (d.outAt && end > Date.now() + 60000))
    throw Error("Attendance cannot be recorded in the future.");
  if (d.outAt && (!Number.isFinite(end) || end <= start || end - start > 24 * 60 * 60000))
    throw Error("Time out must follow time in, within 24 hours.");
  if (d.outAt && d.noon === null) throw Error("Select Yes or No for the noon break.");
  if (
    ![d.breakMinutes, d.other].every((n) => Number.isInteger(n) && n >= 0) ||
    (!d.noon && d.breakMinutes !== 0) ||
    (d.outAt && d.breakMinutes + d.other >= gross(d))
  )
    throw Error("Breaks must be nonnegative whole minutes and leave positive working time.");
  for (const other of others.filter((x) => x.id !== d.id)) {
    if (other.date === d.date) throw Error("There is already a record for this work date.");
    if (
      other.inAt &&
      start < (other.outAt ? Date.parse(other.outAt) : Infinity) &&
      end > Date.parse(other.inAt)
    )
      throw Error("This session overlaps an existing attendance record.");
  }
}
export function creditLimit(d: Day, p: Profile) {
  const weekend = [0, 6].includes(new Date(d.date + "T00:00Z").getUTCDay());
  return weekend && !p.weekends ? 0 : Math.min(net(d), Math.floor(p.dailyCap * 60));
}
export const statuses = [
  "Not started",
  "Clocked in",
  "Incomplete",
  "Pending reconciliation",
  "Credited",
  "Corrected",
] as const;

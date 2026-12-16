import { localValue } from "../../lib/dates";
import type { Day, Profile } from "../../types/domain";

const MINUTES_PER_HOUR = 60;
const MILLISECONDS_PER_MINUTE = 60_000;
const MAX_SESSION_HOURS = 24;
const FUTURE_TOLERANCE = 60_000;

export function gross(day: Pick<Day, "inAt" | "outAt">): number {
  if (!day.inAt || !day.outAt) {
    return 0;
  }

  const elapsed = Date.parse(day.outAt) - Date.parse(day.inAt);

  return Math.max(0, Math.round(elapsed / MILLISECONDS_PER_MINUTE));
}

export function net(day: Day): number {
  return Math.max(0, gross(day) - day.breakMinutes - day.other);
}

export function complete(day: Day): boolean {
  return Boolean(day.inAt && day.outAt && day.noon !== null && day.status !== "Incomplete");
}

function validateDate(day: Day, start: number): void {
  const localDate = localValue(new Date(start)).slice(0, 10);

  if (!Number.isFinite(start) || day.date !== localDate) {
    throw Error("Time in must match the Manila work date.");
  }
}

function validateTimeRange(day: Day, start: number, end: number): void {
  const isFuture =
    start > Date.now() + FUTURE_TOLERANCE ||
    (day.outAt !== "" && end > Date.now() + FUTURE_TOLERANCE);

  if (isFuture) {
    throw Error("Attendance cannot be recorded in the future.");
  }

  const exceedsDay = end - start > MAX_SESSION_HOURS * MINUTES_PER_HOUR * MILLISECONDS_PER_MINUTE;
  const hasInvalidEnd = day.outAt && (!Number.isFinite(end) || end <= start || exceedsDay);

  if (hasInvalidEnd) {
    throw Error("Time out must follow time in, within 24 hours.");
  }
}

function validateBreaks(day: Day): void {
  const breaksAreWholeMinutes = [day.breakMinutes, day.other].every(
    (minutes) => Number.isInteger(minutes) && minutes >= 0,
  );
  const hasBreakWithoutNoon = !day.noon && day.breakMinutes !== 0;
  const consumesWorkingTime = day.outAt && day.breakMinutes + day.other >= gross(day);

  if (!breaksAreWholeMinutes || hasBreakWithoutNoon || consumesWorkingTime) {
    throw Error("Breaks must be nonnegative whole minutes and leave positive working time.");
  }
}

function validateOverlap(day: Day, others: Day[], start: number, end: number): void {
  for (const other of others.filter((candidate) => candidate.id !== day.id)) {
    if (other.date === day.date) {
      throw Error("There is already a record for this work date.");
    }

    const otherStart = Date.parse(other.inAt);
    const otherEnd = other.outAt ? Date.parse(other.outAt) : Infinity;
    const overlaps = other.inAt && start < otherEnd && end > otherStart;

    if (overlaps) {
      throw Error("This session overlaps an existing attendance record.");
    }
  }
}

export function validateDay(day: Day, others: Day[]): void {
  const start = Date.parse(day.inAt);
  const end = day.outAt ? Date.parse(day.outAt) : Infinity;

  validateDate(day, start);
  validateTimeRange(day, start, end);

  if (day.outAt && day.noon === null) {
    throw Error("Select Yes or No for the noon break.");
  }

  validateBreaks(day);
  validateOverlap(day, others, start, end);
}

export function creditLimit(day: Day, profile: Profile): number {
  const weekday = new Date(`${day.date}T00:00Z`).getUTCDay();
  const isWeekend = [0, 6].includes(weekday);

  if (isWeekend && !profile.weekends) {
    return 0;
  }

  return Math.min(net(day), Math.floor(profile.dailyCap * MINUTES_PER_HOUR));
}

export const statuses: Day["status"][] = [
  "Not started",
  "Clocked in",
  "Incomplete",
  "Pending reconciliation",
  "Credited",
  "Corrected",
];

export const tz = "Asia/Manila";

const DAY_IN_MILLISECONDS = 86_400_000;
const MANILA_OFFSET = "+08:00";

function datePart(parts: Intl.DateTimeFormatPart[], type: string): string {
  return parts.find((part) => part.type === type)?.value ?? "";
}

export function localValue(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const year = datePart(parts, "year");
  const month = datePart(parts, "month");
  const day = datePart(parts, "day");
  const hour = datePart(parts, "hour");
  const minute = datePart(parts, "minute");

  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export const today = (): string => localValue().slice(0, 10);

export const dateOffset = (days: number): string =>
  todayFrom(new Date(Date.now() + days * DAY_IN_MILLISECONDS));

export const todayFrom = (date: Date): string => localValue(date).slice(0, 10);

export function pretty(value: string): string {
  if (!value) {
    return "—";
  }

  const dateValue = value.length === 10 ? `${value}T00:00:00${MANILA_OFFSET}` : value;

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: tz,
  }).format(new Date(dateValue));
}

export function clock(value: string): string {
  if (!value) {
    return "—";
  }

  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: tz,
  }).format(new Date(value));
}

export const duration = (minutes: number): string =>
  `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

export function toUTC(value: string): string {
  const datePattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/;

  if (!datePattern.test(value)) {
    throw Error("Enter a valid date and time.");
  }

  const date = new Date(`${value}:00${MANILA_OFFSET}`);

  if (!Number.isFinite(+date) || localValue(date) !== value) {
    throw Error("Enter a valid date and time.");
  }

  return date.toISOString();
}

export const tz = "Asia/Manila";
export function localValue(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (key: string) => parts.find((p) => p.type === key)?.value;
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}
export const today = () => localValue().slice(0, 10);
export const dateOffset = (n: number) => todayFrom(new Date(Date.now() + n * 86400000));
export const todayFrom = (d: Date) => localValue(d).slice(0, 10);
export const pretty = (s: string) =>
  s
    ? new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: tz,
      }).format(new Date(s.length === 10 ? s + "T00:00:00+08:00" : s))
    : "—";
export const clock = (s: string) =>
  s
    ? new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(
        new Date(s),
      )
    : "—";
export const duration = (n: number) => `${Math.floor(n / 60)}h ${n % 60}m`;
export const toUTC = (s: string) => {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s)) throw Error("Enter a valid date and time.");
  const date = new Date(s + ":00+08:00");
  if (!Number.isFinite(+date) || localValue(date) !== s)
    throw Error("Enter a valid date and time.");
  return date.toISOString();
};

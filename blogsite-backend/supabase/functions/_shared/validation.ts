export const MAX_EVIDENCE_BYTES = 2_000_000;
export const MAX_LOGO_BYTES = 650_000;
export const MAX_COVER_BYTES = 525_000;
export const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;

const MINUTES_PER_HOUR = 60;
const MS_PER_MINUTE = 60_000;
const MAX_SESSION_HOURS = 24;
const FUTURE_TOLERANCE_MS = 60_000;
const TZ = "Asia/Manila";

export interface EvidenceRecord {
  key: string;
  bytes: number;
  mime: string;
  checksum: string;
  received: string;
  reported: string;
  revision: number;
}

export interface AttendanceDayPayload {
  id: string;
  date: string;
  inAt: string;
  outAt: string;
  noon: boolean | null;
  breakMinutes: number;
  other: number;
  credited: number;
  status:
    | "Not started"
    | "Clocked in"
    | "Incomplete"
    | "Pending reconciliation"
    | "Credited"
    | "Corrected";
  inImage?: EvidenceRecord;
  outImage?: EvidenceRecord;
  reference?: string;
}

export interface PracticumProfilePayload {
  company: string;
  logo: string;
  address: string;
  department: string;
  position: string;
  supervisor: string;
  designation: string;
  contact: string;
  start: string;
  end: string;
  student: string;
  studentId: string;
  program: string;
  section: string;
  adviser: string;
  hours: number;
  breakDefault: number;
  dailyCap: number;
  weekends: boolean;
  publicPlacement: string;
}

export class ValidationError extends Error {
  status = 400;
}

export function manilaDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function grossMinutes(day: Pick<AttendanceDayPayload, "inAt" | "outAt">): number {
  if (!day.inAt || !day.outAt) {
    return 0;
  }
  const elapsed = Date.parse(day.outAt) - Date.parse(day.inAt);
  return Math.max(0, Math.round(elapsed / MS_PER_MINUTE));
}

export function netMinutes(day: AttendanceDayPayload): number {
  return Math.max(0, grossMinutes(day) - day.breakMinutes - day.other);
}

export function creditLimitForDay(
  day: AttendanceDayPayload,
  profile: Pick<PracticumProfilePayload, "weekends" | "dailyCap">,
): number {
  const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay();
  if ((weekday === 0 || weekday === 6) && !profile.weekends) {
    return 0;
  }
  return Math.min(netMinutes(day), Math.floor(profile.dailyCap * MINUTES_PER_HOUR));
}

export function validateAttendanceDay(
  day: AttendanceDayPayload,
  others: AttendanceDayPayload[],
): void {
  const start = Date.parse(day.inAt);
  const end = day.outAt ? Date.parse(day.outAt) : Number.POSITIVE_INFINITY;

  if (!Number.isFinite(start)) {
    throw new ValidationError("Enter a valid date and time.");
  }

  const localDate = manilaDateKey(new Date(start));
  if (day.date !== localDate) {
    throw new ValidationError("Time in must match the Manila work date.");
  }

  if (
    start > Date.now() + FUTURE_TOLERANCE_MS ||
    (day.outAt !== "" && end > Date.now() + FUTURE_TOLERANCE_MS)
  ) {
    throw new ValidationError("Attendance cannot be recorded in the future.");
  }

  const maxSessionMs = MAX_SESSION_HOURS * MINUTES_PER_HOUR * MS_PER_MINUTE;
  if (day.outAt && (!Number.isFinite(end) || end <= start || end - start > maxSessionMs)) {
    throw new ValidationError("Time out must follow time in, within 24 hours.");
  }

  if (day.outAt && day.noon === null) {
    throw new ValidationError("Select Yes or No for the noon break.");
  }

  const breaksValid =
    Number.isInteger(day.breakMinutes) &&
    day.breakMinutes >= 0 &&
    Number.isInteger(day.other) &&
    day.other >= 0;
  const breakWithoutNoon = !day.noon && day.breakMinutes !== 0;
  const consumesAllTime = day.outAt !== "" && day.breakMinutes + day.other >= grossMinutes(day);

  if (!breaksValid || breakWithoutNoon || consumesAllTime) {
    throw new ValidationError(
      "Breaks must be nonnegative whole minutes and leave positive working time.",
    );
  }

  for (const existing of others) {
    if (existing.id === day.id) {
      continue;
    }
    if (existing.date === day.date) {
      throw new ValidationError("There is already a record for this work date.");
    }
    const existingStart = Date.parse(existing.inAt);
    const existingEnd = existing.outAt ? Date.parse(existing.outAt) : Number.POSITIVE_INFINITY;
    if (existing.inAt && start < existingEnd && end > existingStart) {
      throw new ValidationError("This session overlaps an existing attendance record.");
    }
  }
}

export function detectImageMime(bytes: Uint8Array): (typeof ALLOWED_IMAGE_MIMES)[number] | null {
  if (bytes.length < 12) {
    return null;
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export function validateEvidenceBytes(
  bytes: Uint8Array,
  declaredMime?: string,
  maxBytes = MAX_EVIDENCE_BYTES,
): (typeof ALLOWED_IMAGE_MIMES)[number] {
  if (!bytes.length || bytes.length > maxBytes) {
    throw new ValidationError(`Image must be between 1 byte and ${maxBytes} bytes.`);
  }
  const detected = detectImageMime(bytes);
  if (!detected) {
    throw new ValidationError(
      "This image cannot be decoded. Choose a readable JPEG, PNG, or WebP.",
    );
  }
  if (declaredMime && declaredMime !== detected) {
    throw new ValidationError("Declared image MIME type does not match file header.");
  }
  return detected;
}

export function extractYoutubeId(url: string): string | undefined {
  if (!url) {
    return undefined;
  }
  try {
    const parsed = new URL(url);
    const id =
      parsed.hostname === "youtu.be"
        ? parsed.pathname.slice(1)
        : ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(parsed.hostname)
          ? (parsed.searchParams.get("v") ??
            parsed.pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1])
          : undefined;
    return /^[\w-]{11}$/.test(id ?? "") ? id : undefined;
  } catch {
    return undefined;
  }
}

export function sanitizeText(value: string, maxLen: number): string {
  return value.replaceAll("\0", "").trim().slice(0, maxLen);
}

export function validateEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) || normalized.length > 254) {
    throw new ValidationError("Enter a valid email address.");
  }
  return normalized;
}

export function validateProfilePayload(input: PracticumProfilePayload): PracticumProfilePayload {
  if (typeof input.student !== "string" || input.student.trim().length < 3) {
    throw new ValidationError("Student name must be at least 3 characters.");
  }
  if (typeof input.program !== "string" || input.program.trim().length < 3) {
    throw new ValidationError("Program must be at least 3 characters.");
  }
  if (typeof input.adviser !== "string" || input.adviser.trim().length < 3) {
    throw new ValidationError("Adviser name must be at least 3 characters.");
  }
  if (!Number.isInteger(input.hours) || input.hours < 1 || input.hours > 5000) {
    throw new ValidationError("Required training hours must be an integer between 1 and 5000.");
  }
  if (!Number.isInteger(input.breakDefault) || input.breakDefault < 0 || input.breakDefault > 240) {
    throw new ValidationError("Default noon break must be between 0 and 240 minutes.");
  }
  if (typeof input.dailyCap !== "number" || input.dailyCap < 1 || input.dailyCap > 24) {
    throw new ValidationError("Daily credit cap must be between 1 and 24 hours.");
  }
  if (input.start && input.end && input.end < input.start) {
    throw new ValidationError("End date must not precede start date.");
  }
  if (typeof input.publicPlacement !== "string" || input.publicPlacement.trim().length < 15) {
    throw new ValidationError("Public placement description must be at least 15 characters.");
  }
  if (
    input.logo &&
    !/^https?:\/\//i.test(input.logo) &&
    !/^data:image\/(?:jpeg|png|webp);base64,/.test(input.logo)
  ) {
    throw new ValidationError("Logo must be an HTTP(S) URL or valid image data URL.");
  }
  return {
    ...input,
    company: sanitizeText(input.company ?? "", 150),
    logo: (input.logo ?? "").slice(0, 900_000),
    address: sanitizeText(input.address ?? "", 300),
    department: sanitizeText(input.department ?? "", 150),
    position: sanitizeText(input.position ?? "", 150),
    supervisor: sanitizeText(input.supervisor ?? "", 150),
    designation: sanitizeText(input.designation ?? "", 150),
    contact: sanitizeText(input.contact ?? "", 150),
    start: sanitizeText(input.start ?? "", 20),
    end: sanitizeText(input.end ?? "", 20),
    student: sanitizeText(input.student, 150),
    studentId: sanitizeText(input.studentId ?? "", 100),
    program: sanitizeText(input.program, 150),
    section: sanitizeText(input.section ?? "", 100),
    adviser: sanitizeText(input.adviser, 150),
    weekends: Boolean(input.weekends),
    publicPlacement: sanitizeText(input.publicPlacement, 600),
  };
}

import { evidenceStorage } from "../../services/evidence";
import { clock, duration, pretty } from "../../lib/dates";
import type { Day, Profile } from "../../types/domain";
import { net } from "../attendance/rules";

export const reportTypes = [
  "Daily Time Record",
  "Weekly attendance report",
  "Monthly attendance report",
  "Cumulative practicum report",
] as const;

export type Report = {
  type: (typeof reportTypes)[number];
  paper: "a4" | "long";
  start: string;
  end: string;
  include: boolean;
  days: Day[];
  profile: Profile;
  generated: string;
};

export type Band = {
  data: string;
  width: number;
  height: number;
};

export type Bands = {
  header: Band;
  footer: Band;
};

export const reportCols = [
  "Work date",
  "Time in",
  "Time out",
  "Noon break",
  "Other break",
  "Logged",
  "Credited",
  "Status",
];

export function reportRow(day: Day): string[] {
  const timeOut =
    day.outAt && pretty(day.outAt) !== pretty(day.date)
      ? `${clock(day.outAt)} (${pretty(day.outAt)})`
      : clock(day.outAt);
  const noonBreak = day.noon === null ? "—" : day.noon ? `${day.breakMinutes} min` : "No";

  return [
    day.date,
    clock(day.inAt),
    timeOut,
    noonBreak,
    `${day.other} min`,
    duration(net(day)),
    duration(day.credited),
    day.status,
  ];
}

export function totals(days: Day[]) {
  return days.reduce(
    (summary, day) => ({
      logged: summary.logged + net(day),
      credited: summary.credited + day.credited,
    }),
    { logged: 0, credited: 0 },
  );
}

export function snapshot(report: Report): void {
  const snapshots = JSON.parse(localStorage.getItem("ojt-report-snapshots") || "[]") as Report[];
  const nextSnapshots = [report, ...snapshots].slice(0, 8);

  localStorage.setItem("ojt-report-snapshots", JSON.stringify(nextSnapshots));
}

function escapeCsvValue(value: string): string {
  const safeValue = /^\s*[=+@-]/.test(value) ? `'${value}` : value;

  return `"${safeValue.replaceAll('"', '""')}"`;
}

export function csv(report: Report): string {
  const summary = totals(report.days);
  const rows: string[][] = [
    [report.type],
    ["Student-generated; subject to validation"],
    ["Student", report.profile.student],
    ["Student ID", report.profile.studentId],
    ["Program", report.profile.program],
    ["Section", report.profile.section],
    ["Company", report.profile.company],
    ["Company address", report.profile.address],
    ["Department", report.profile.department],
    ["Position", report.profile.position],
    ["Supervisor", report.profile.supervisor],
    ["Adviser", report.profile.adviser],
    ["Reporting period", report.start || "All dates", report.end || "Present"],
    ["Generated (UTC)", report.generated],
    [],
    reportCols,
    ...report.days.map(reportRow),
    ["Totals", "", "", "", "", duration(summary.logged), duration(summary.credited)],
  ];

  return `\uFEFF${rows.map((row) => row.map(escapeCsvValue).join(",")).join("\r\n")}`;
}

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = name;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function asURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("Unable to read image."));
    reader.readAsDataURL(blob);
  });
}

function addReportMetadata(
  document: InstanceType<typeof import("jspdf").jsPDF>,
  report: Report,
  x: number,
  top: number,
  content: number,
): number {
  const profile = report.profile;

  document.setProperties({
    title: report.type,
    author: profile.student,
    subject: "Student-generated practicum attendance; subject to validation",
  });
  document.setFontSize(17);
  document.text(report.type, x, top + 3);
  document.setFontSize(9);

  const lines = [
    `Student: ${profile.student}  |  ID: ${profile.studentId || "Not set"}`,
    `Program: ${profile.program}${profile.section ? " / " + profile.section : ""}`,
    `Company: ${profile.company || "Not configured"}${profile.address ? " / " + profile.address : ""}`,
    `Department / position: ${[profile.department, profile.position].filter(Boolean).join(" / ") || "Not set"}`,
    `Supervisor: ${profile.supervisor || "Not configured"}${profile.designation ? " / " + profile.designation : ""}${profile.contact ? " / " + profile.contact : ""}`,
    `Adviser: ${profile.adviser}`,
    `Reporting period: ${report.start || "All dates"} to ${report.end || "present"} (Asia/Manila)`,
    `Generated: ${report.generated.slice(0, 16).replace("T", " ")} UTC. Student-generated and subject to validation.`,
  ];

  let y = top + 10;

  for (const line of lines) {
    const wrapped = document.splitTextToSize(line, content);

    document.text(wrapped, x, y);
    y += wrapped.length * 4.2;
  }

  return y;
}

function addSignatures(
  document: InstanceType<typeof import("jspdf").jsPDF>,
  report: Report,
  x: number,
  y: number,
  content: number,
  width: number,
  height: number,
  top: number,
  bottom: number,
): void {
  let signatureY = y;

  if (signatureY + 32 > height - bottom) {
    document.addPage();
    signatureY = top;
  }

  document.setDrawColor(95);
  document.setFontSize(9);
  document.line(x, signatureY + 16, x + content * 0.42, signatureY + 16);
  document.line(x + content * 0.55, signatureY + 16, width - x, signatureY + 16);
  document.text("Student signature / date", x, signatureY + 21);
  document.text("Supervisor / adviser signature / date", x + content * 0.55, signatureY + 21);

  if (report.include && !report.days.length) {
    document.addPage();
    document.setFontSize(15);
    document.text("Clock evidence appendix", x, 15);
    document.setFontSize(10);
    document.text("No attendance records in this reporting period.", x, 25);
  }
}

async function addEvidenceAppendix(
  document: InstanceType<typeof import("jspdf").jsPDF>,
  report: Report,
  x: number,
  top: number,
  bottom: number,
  content: number,
  height: number,
): Promise<void> {
  if (!report.include) {
    return;
  }

  for (const day of report.days) {
    document.addPage();
    document.setFontSize(15);
    document.text(`Clock evidence appendix | ${day.date}`, x, top + 5);

    const boxHeight = (height - bottom - top - 30) / 2;
    const evidenceRows = [
      ["Clock in", day.inImage, day.inAt],
      ["Clock out", day.outImage, day.outAt],
    ] as const;

    for (const [index, [label, evidence, time]] of evidenceRows.entries()) {
      const y = top + 15 + index * (boxHeight + 5);

      document.setFontSize(10);
      document.text(
        `${label} | ${time ? `${pretty(time)} ${clock(time)}` : "Not recorded"} (Asia/Manila)`,
        x,
        y,
      );

      const blob = evidence ? await evidenceStorage.get(evidence.key) : undefined;

      if (!blob) {
        document.text("No local image available.", x, y + 6);
        continue;
      }

      const data = await asURL(blob);
      const image = document.getImageProperties(data);
      const scale = Math.min(content / image.width, (boxHeight - 6) / image.height);

      document.addImage(data, "JPEG", x, y + 3, image.width * scale, image.height * scale);
    }
  }
}

function addPageNumbers(
  document: InstanceType<typeof import("jspdf").jsPDF>,
  bands: Bands | undefined,
  x: number,
  headerHeight: number,
  footerHeight: number,
): void {
  const width = document.internal.pageSize.getWidth();
  const height = document.internal.pageSize.getHeight();
  const pageCount = document.getNumberOfPages();

  for (let page = 1; page <= pageCount; page += 1) {
    document.setPage(page);

    if (bands) {
      const content = width - 2 * x;

      document.addImage(bands.header.data, "JPEG", x, 8, content, headerHeight);
      document.addImage(
        bands.footer.data,
        "JPEG",
        x,
        height - 8 - footerHeight,
        content,
        footerHeight,
      );
    }

    document.setFontSize(8);
    document.setTextColor(85);
    document.text(`Page ${page} of ${pageCount}`, width - x, height - 3, { align: "right" });
    document.setTextColor(0);
  }
}

export async function makePdf(report: Report, bands?: Bands) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const document = new jsPDF({
    unit: "mm",
    format: report.paper === "a4" ? "a4" : [215.9, 330.2],
  });
  const width = document.internal.pageSize.getWidth();
  const height = document.internal.pageSize.getHeight();
  const x = 14;
  const content = width - 2 * x;
  const headerHeight = bands ? (content * bands.header.height) / bands.header.width : 0;
  const footerHeight = bands ? (content * bands.footer.height) / bands.footer.width : 0;
  const top = 10 + headerHeight + 5;
  const bottom = 12 + footerHeight;
  const y = addReportMetadata(document, report, x, top, content);
  const summary = totals(report.days);
  const cleanCell = (value: string) => value.replaceAll("—", "-").replaceAll("–", "-");

  autoTable(document, {
    head: [reportCols],
    body: report.days.map((day) => reportRow(day).map(cleanCell)),
    foot: [["Totals", "", "", "", "", duration(summary.logged), duration(summary.credited), ""]],
    startY: y + 2,
    margin: { left: x, right: x, top, bottom },
    showHead: "everyPage",
    showFoot: "lastPage",
    styles: { fontSize: 8, cellPadding: 2.1, overflow: "linebreak" },
    headStyles: { fillColor: [43, 55, 46] },
    footStyles: { fillColor: [43, 55, 46] },
  });

  const signatureY =
    (document as typeof document & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
    y;

  addSignatures(document, report, x, signatureY, content, width, height, top, bottom);
  await addEvidenceAppendix(document, report, x, top, bottom, content, height);
  addPageNumbers(document, bands, x, headerHeight, footerHeight);

  return document;
}

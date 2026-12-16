import type { Day, Profile } from "../../types/domain";
import { clock, duration, pretty } from "../../lib/dates";
import { net } from "../attendance/rules";
import { evidenceStorage } from "../../services/evidence";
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
export type Band = { data: string; width: number; height: number };
export type Bands = { header: Band; footer: Band };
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
export const reportRow = (d: Day) => [
  d.date,
  clock(d.inAt),
  d.outAt && pretty(d.outAt) !== pretty(d.date)
    ? `${clock(d.outAt)} (${pretty(d.outAt)})`
    : clock(d.outAt),
  d.noon === null ? "—" : d.noon ? `${d.breakMinutes} min` : "No",
  `${d.other} min`,
  duration(net(d)),
  duration(d.credited),
  d.status,
];
export const totals = (days: Day[]) =>
  days.reduce((a, d) => ({ logged: a.logged + net(d), credited: a.credited + d.credited }), {
    logged: 0,
    credited: 0,
  });
export function snapshot(r: Report) {
  const list = JSON.parse(localStorage.getItem("ojt-report-snapshots") || "[]") as Report[];
  localStorage.setItem("ojt-report-snapshots", JSON.stringify([r, ...list].slice(0, 8)));
}
export function csv(r: Report) {
  const t = totals(r.days);
  const rows = [
    [r.type],
    ["Student-generated; subject to validation"],
    ["Student", r.profile.student],
    ["Student ID", r.profile.studentId],
    ["Program", r.profile.program],
    ["Section", r.profile.section],
    ["Company", r.profile.company],
    ["Company address", r.profile.address],
    ["Department", r.profile.department],
    ["Position", r.profile.position],
    ["Supervisor", r.profile.supervisor],
    ["Adviser", r.profile.adviser],
    ["Reporting period", r.start || "All dates", r.end || "Present"],
    ["Generated (UTC)", r.generated],
    [],
    reportCols,
    ...r.days.map(reportRow),
    ["Totals", "", "", "", "", duration(t.logged), duration(t.credited)],
  ];
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row.map((x) => `"${(/^\s*[=+@-]/.test(x) ? "'" + x : x).replaceAll('"', '""')}"`).join(","),
      )
      .join("\r\n")
  );
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const asURL = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(Error("Unable to read image."));
    fr.readAsDataURL(b);
  });
export async function makePdf(r: Report, bands?: Bands) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ unit: "mm", format: r.paper === "a4" ? "a4" : [215.9, 330.2] });
  const w = doc.internal.pageSize.getWidth(),
    h = doc.internal.pageSize.getHeight(),
    x = 14,
    content = w - 2 * x;
  const headerH = bands ? (content * bands.header.height) / bands.header.width : 0,
    footerH = bands ? (content * bands.footer.height) / bands.footer.width : 0;
  const top = 10 + headerH + 5,
    bottom = 12 + footerH;
  doc.setProperties({
    title: r.type,
    author: r.profile.student,
    subject: "Student-generated practicum attendance; subject to validation",
  });
  const p = r.profile;
  doc.setFontSize(17);
  doc.text(r.type, x, top + 3);
  doc.setFontSize(9);
  const lines = [
    `Student: ${p.student}  |  ID: ${p.studentId || "Not set"}`,
    `Program: ${p.program}${p.section ? " / " + p.section : ""}`,
    `Company: ${p.company || "Not configured"}${p.address ? " / " + p.address : ""}`,
    `Department / position: ${[p.department, p.position].filter(Boolean).join(" / ") || "Not set"}`,
    `Supervisor: ${p.supervisor || "Not configured"}${p.designation ? " / " + p.designation : ""}${p.contact ? " / " + p.contact : ""}`,
    `Adviser: ${p.adviser}`,
    `Reporting period: ${r.start || "All dates"} to ${r.end || "present"} (Asia/Manila)`,
    `Generated: ${r.generated.slice(0, 16).replace("T", " ")} UTC. Student-generated and subject to validation.`,
  ];
  let y = top + 10;
  for (const line of lines) {
    const wrapped = doc.splitTextToSize(line, content);
    doc.text(wrapped, x, y);
    y += wrapped.length * 4.2;
  }
  const t = totals(r.days);
  const cell = (str: string) => str.replaceAll("—", "-").replaceAll("–", "-");
  autoTable(doc, {
    head: [reportCols],
    body: r.days.map((d) => reportRow(d).map(cell)),
    foot: [["Totals", "", "", "", "", duration(t.logged), duration(t.credited), ""]],
    startY: y + 2,
    margin: { left: x, right: x, top, bottom },
    showHead: "everyPage",
    showFoot: "lastPage",
    styles: { fontSize: 8, cellPadding: 2.1, overflow: "linebreak" },
    headStyles: { fillColor: [43, 55, 46] },
    footStyles: { fillColor: [43, 55, 46] },
  });
  let sig = (doc as typeof doc & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
  if (sig + 32 > h - bottom) {
    doc.addPage();
    sig = top;
  }
  doc.setDrawColor(95);
  doc.setFontSize(9);
  doc.line(x, sig + 16, x + content * 0.42, sig + 16);
  doc.line(x + content * 0.55, sig + 16, w - x, sig + 16);
  doc.text("Student signature / date", x, sig + 21);
  doc.text("Supervisor / adviser signature / date", x + content * 0.55, sig + 21);
  if (r.include && !r.days.length) {
    doc.addPage();
    doc.setFontSize(15);
    doc.text("Clock evidence appendix", x, top + 5);
    doc.setFontSize(10);
    doc.text("No attendance records in this reporting period.", x, top + 15);
  }
  if (r.include)
    for (const d of r.days) {
      doc.addPage();
      doc.setFontSize(15);
      doc.text(`Clock evidence appendix | ${d.date}`, x, top + 5);
      const boxHeight = (h - bottom - top - 30) / 2;
      for (const [i, [label, evidence, time]] of (
        [
          ["Clock in", d.inImage, d.inAt],
          ["Clock out", d.outImage, d.outAt],
        ] as const
      ).entries()) {
        const yy = top + 15 + i * (boxHeight + 5);
        doc.setFontSize(10);
        doc.text(
          `${label} | ${time ? `${pretty(time)} ${clock(time)}` : "Not recorded"} (Asia/Manila)`,
          x,
          yy,
        );
        const blob = evidence ? await evidenceStorage.get(evidence.key) : undefined;
        if (!blob) {
          doc.text("No local image available.", x, yy + 6);
          continue;
        }
        const data = await asURL(blob);
        const image = doc.getImageProperties(data);
        const scale = Math.min(content / image.width, (boxHeight - 6) / image.height);
        doc.addImage(data, "JPEG", x, yy + 3, image.width * scale, image.height * scale);
      }
    }
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i);
    if (bands) {
      doc.addImage(bands.header.data, "JPEG", x, 8, content, headerH);
      doc.addImage(bands.footer.data, "JPEG", x, h - 8 - footerH, content, footerH);
    }
    doc.setFontSize(8);
    doc.setTextColor(85);
    doc.text(`Page ${i} of ${doc.getNumberOfPages()}`, w - x, h - 3, { align: "right" });
    doc.setTextColor(0);
  }
  return doc;
}

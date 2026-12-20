import { useEffect, useState } from "react";
import { Download, FileText, Printer } from "lucide-react";
import { Button, Field, Heading, Notice, field, panel } from "../../components/ui";
import { dateOffset, duration, today } from "../../lib/dates";
import { backendApi } from "../../services/api";
import { useStore } from "../../services/store";
import {
  csv,
  download,
  makePdf,
  reportCols,
  reportRow,
  reportTypes,
  snapshot,
  totals,
  type Bands,
  type Report,
} from "./export";

export default function Reports() {
  const { state, role } = useStore();
  const [type, setType] = useState<Report["type"]>(reportTypes[0]);
  const [paper, setPaper] = useState<Report["paper"]>("a4");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [include, setInclude] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [bands, setBands] = useState<Bands | undefined>(undefined);
  const [art, setArt] = useState<File>();
  const [top, setTop] = useState(17);
  const [bottom, setBottom] = useState(9);
  const [generated] = useState(() => new Date().toISOString());

  useEffect(() => {
    let active = true;
    void backendApi.reports
      .getLetterhead()
      .then((res) => {
        if (active && res.bands) {
          setBands(res.bands);
        }
      })
      .catch(() => {
        // Ignore if letterhead is not configured yet.
      });
    return () => {
      active = false;
    };
  }, []);
  const r: Report = {
    type,
    paper,
    start,
    end,
    include,
    profile: state.profile,
    generated,
    days: state.days
      .filter((d) => (!start || d.date >= start) && (!end || d.date <= end))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
  const t = totals(r.days);
  const invalid = !!(start && end && start > end);
  function preset(next: Report["type"]): void {
    setType(next);
    if (next === reportTypes[1]) {
      setStart(dateOffset(-6));
      setEnd(today());
    } else if (next === reportTypes[2]) {
      setStart(today().slice(0, 7) + "-01");
      setEnd(today());
    } else {
      setStart("");
      setEnd("");
    }
  }
  async function importBand(): Promise<void> {
    if (!art) {
      setMessage("Select the original letterhead image.");
      return;
    }
    if (
      !Number.isFinite(top) ||
      !Number.isFinite(bottom) ||
      top < 2 ||
      top > 30 ||
      bottom < 2 ||
      bottom > 20
    ) {
      setMessage("Choose a header crop between 2–30% and a footer crop between 2–20%.");
      return;
    }
    try {
      const img = await createImageBitmap(art);
      const crop = (percent: number, footer: boolean) => {
        const height = Math.round((img.height * percent) / 100);
        const width = img.width;
        const canvas = document.createElement("canvas");

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");

        if (!ctx) {
          throw Error("Image cropping is not supported.");
        }

        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, width, height);

        ctx.drawImage(img, 0, footer ? img.height - height : 0, width, height, 0, 0, width, height);

        return { data: canvas.toDataURL("image/jpeg", 0.95), width, height };
      };
      try {
        if (img.height > img.width * 2 || img.height < img.width) {
          throw Error("Choose the original portrait letterhead image.");
        }

        const b = { header: crop(top, false), footer: crop(bottom, true) };
        await backendApi.reports.saveLetterhead(b);
        setBands(b);
        setMessage("Original letterhead bands saved. Check both crops in the preview.");
      } finally {
        img.close();
      }
    } catch (e) {
      setMessage(`Letterhead was not saved: ${(e as Error).message}`);
    }
  }
  async function output(action: "pdf" | "csv" | "print"): Promise<void> {
    if (invalid) {
      return;
    }

    setBusy(true);
    setMessage("");
    const popup = action === "print" ? window.open("about:blank", "_blank") : null;

    try {
      if (action === "print" && !popup) {
        throw Error("Allow pop-ups for this site to open the print preview.");
      }

      const name = `ojt-${type.toLowerCase().replaceAll(" ", "-")}-${today()}`;

      if (action === "csv") {
        download(new Blob([csv(r)], { type: "text/csv;charset=utf-8" }), `${name}.csv`);
      } else {
        const document = await makePdf(r, bands);

        if (action === "print" && popup) {
          document.autoPrint();
          const url = URL.createObjectURL(document.output("blob"));

          popup.location.href = url;
          setTimeout(() => URL.revokeObjectURL(url), 120_000);
        } else {
          document.save(`${name}.pdf`);
        }
      }

      try {
        await snapshot(r);
        setMessage(
          action === "print"
            ? "Print-ready PDF opened."
            : "Report downloaded; a snapshot was saved.",
        );
      } catch {
        setMessage("Report generated, but the snapshot could not be saved.");
      }
    } catch (cause) {
      popup?.close();
      setMessage(cause instanceof Error ? cause.message : "Report generation failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        title="Reports"
        description="Preview and export student-generated attendance reports."
      />
      <section className={`${panel} mb-4 grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4`}>
        <Field label="Report type">
          <select
            className={field}
            value={type}
            onChange={(e) => preset(e.target.value as Report["type"])}
          >
            {reportTypes.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
        <Field label="Paper size">
          <select
            className={field}
            value={paper}
            onChange={(e) => setPaper(e.target.value as Report["paper"])}
          >
            <option value="a4">A4 · 210 × 297 mm</option>
            <option value="long">Long bond · 8.5 × 13 in</option>
          </select>
        </Field>
        <Field label="Start date">
          <input
            className={field}
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </Field>
        <Field label="End date">
          <input
            className={field}
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </Field>
        <label className="flex min-h-11 items-center gap-3 sm:col-span-2">
          <input
            className="size-5"
            type="checkbox"
            checked={include}
            onChange={(e) => setInclude(e.target.checked)}
          />{" "}
          Include clock evidence appendix (PDF only)
        </label>
      </section>
      {!bands && (
        <div className="mb-4">
          <Notice>
            Original Gordon College CCS letterhead is not included in the supplied files. Reports
            export without institutional artwork until the original is imported.
          </Notice>
        </div>
      )}
      {role === "student" && (
        <details className={`${panel} mb-4 px-4 pb-2`}>
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">
            Original letterhead artwork
          </summary>
          <p className="mb-3 text-muted">
            Import the authorized, unmodified portrait source. The top and bottom bands are cropped
            separately and placed on every PDF page without stretching.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Original letterhead image">
              <input
                type="file"
                accept="image/webp,image/png,image/jpeg"
                className={field}
                onChange={(e) => setArt(e.target.files?.[0])}
              />
            </Field>
            <Field label="Header crop (%)">
              <input
                type="number"
                min={2}
                max={30}
                className={field}
                value={top}
                onChange={(e) => setTop(e.target.valueAsNumber)}
              />
            </Field>
            <Field label="Footer crop (%)">
              <input
                type="number"
                min={2}
                max={20}
                className={field}
                value={bottom}
                onChange={(e) => setBottom(e.target.valueAsNumber)}
              />
            </Field>
          </div>
          <div className="my-3 flex flex-wrap gap-2">
            <Button onClick={() => void importBand()}>Import letterhead bands</Button>
            {bands && (
              <Button
                onClick={() => {
                  void backendApi.reports.deleteLetterhead().then(() => {
                    setBands(undefined);
                    setMessage("Letterhead removed.");
                  });
                }}
              >
                Remove artwork
              </Button>
            )}
          </div>
        </details>
      )}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button
          variant="primary"
          className="col-span-2 sm:col-span-1"
          disabled={busy || invalid}
          onClick={() => void output("pdf")}
        >
          <Download size={17} /> Download PDF
        </Button>
        <Button disabled={busy || invalid} onClick={() => void output("csv")}>
          <FileText size={17} /> Download CSV
        </Button>
        <Button disabled={busy || invalid} onClick={() => void output("print")}>
          <Printer size={17} /> Print report
        </Button>
      </div>
      {(message || busy || invalid) && (
        <div className="mb-4">
          <Notice>
            {invalid
              ? "End date must be on or after the start date."
              : busy
                ? "Generating report…"
                : message}
          </Notice>
        </div>
      )}
      {!invalid && (
        <section className={`${panel} p-4 sm:p-6`} aria-label="Report preview">
          {bands && (
            <img className="mb-4 w-full" src={bands.header.data} alt="Imported report header" />
          )}
          <p className="text-muted">Report preview · {paper === "a4" ? "A4" : "Long bond"}</p>
          <h2 className="mt-2 text-2xl font-extrabold">{type}</h2>
          <p className="mt-1 text-muted">Student-generated and subject to validation.</p>
          <dl className="my-4 grid gap-2 sm:grid-cols-2">
            {[
              [
                "Student",
                `${r.profile.student}${r.profile.studentId ? " · " + r.profile.studentId : ""}`,
              ],
              [
                "Program",
                `${r.profile.program}${r.profile.section ? " · " + r.profile.section : ""}`,
              ],
              [
                "Company",
                [r.profile.company, r.profile.address].filter(Boolean).join(" · ") ||
                  "Not configured",
              ],
              [
                "Department / position",
                [r.profile.department, r.profile.position].filter(Boolean).join(" · ") ||
                  "Not configured",
              ],
              [
                "Supervisor",
                [r.profile.supervisor, r.profile.designation, r.profile.contact]
                  .filter(Boolean)
                  .join(" · ") || "Not configured",
              ],
              ["Adviser", r.profile.adviser],
              ["Period", `${start || "All dates"} to ${end || "present"} · Manila`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-muted">{k}</dt>
                <dd className="font-bold">{v}</dd>
              </div>
            ))}
          </dl>
          {!r.days.length ? (
            <Notice>No attendance records in this period.</Notice>
          ) : (
            <>
              <p className="mb-1.5 text-xs text-muted md:hidden">
                Swipe horizontally to view all columns.
              </p>
              <div className="overflow-x-auto" aria-label="Scrollable report rows">
                <table className="w-full text-left">
                  <thead className="bg-paper">
                    <tr>
                      {reportCols.map((c) => (
                        <th className="px-2 py-3 whitespace-nowrap" key={c}>
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {r.days.map((d) => (
                      <tr className="border-t border-line" key={d.id}>
                        {reportRow(d).map((v, i) => (
                          <td key={i} className="px-2 py-2 whitespace-nowrap">
                            {v}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="mt-4 font-bold">
            Logged: {duration(t.logged)} · Credited: {duration(t.credited)}
          </p>
          {include && (
            <p className="mt-2 text-muted">
              The exported PDF includes a separate evidence appendix for each selected attendance
              record.
            </p>
          )}
          <div className="mt-8 grid grid-cols-1 gap-6 sm:mt-10 sm:grid-cols-2 sm:gap-5">
            <p className="border-t border-line pt-2">Student signature / date</p>
            <p className="border-t border-line pt-2">Supervisor / adviser signature / date</p>
          </div>
          {bands && (
            <img className="mt-5 w-full" src={bands.footer.data} alt="Imported report footer" />
          )}
        </section>
      )}
    </>
  );
}

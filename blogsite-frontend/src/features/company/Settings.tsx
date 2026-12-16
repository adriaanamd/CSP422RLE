import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button, Field, Heading, Notice, field, panel } from "../../components/ui";
import type { Profile } from "../../types/domain";
import { useStore } from "../../services/store";
const schema = z
  .object({
    company: z.string().trim().max(150),
    logo: z
      .string()
      .max(900000)
      .refine(
        (s) => !s || /^https?:\/\//i.test(s) || /^data:image\/(?:jpeg|png|webp);base64,/.test(s),
        "Enter an HTTP(S) image URL or choose an image.",
      ),
    address: z.string().max(300),
    department: z.string().max(150),
    position: z.string().max(150),
    supervisor: z.string().max(150),
    designation: z.string().max(150),
    contact: z.string().max(150),
    start: z.string(),
    end: z.string(),
    student: z.string().trim().min(3),
    studentId: z.string().max(100),
    program: z.string().trim().min(3),
    section: z.string().max(100),
    adviser: z.string().trim().min(3),
    hours: z.number().int().min(1).max(5000),
    breakDefault: z.number().int().min(0).max(240),
    dailyCap: z.number().min(1).max(24),
    weekends: z.boolean(),
    publicPlacement: z.string().trim().min(15).max(600),
  })
  .refine((x) => !x.start || !x.end || x.end >= x.start, {
    path: ["end"],
    message: "End date must not precede start date.",
  });
const groups: { title: string; fields: [keyof Profile, string, string?][] }[] = [
  {
    title: "Company and placement",
    fields: [
      ["company", "Company name"],
      ["logo", "Company logo URL"],
      ["address", "Company address"],
      ["department", "Department"],
      ["position", "Internship position"],
      ["supervisor", "Immediate supervisor"],
      ["designation", "Supervisor designation"],
      ["contact", "Contact information"],
      ["start", "Internship start date", "date"],
      ["end", "Internship end date", "date"],
    ],
  },
  {
    title: "Student and adviser",
    fields: [
      ["student", "Student name"],
      ["studentId", "Student ID"],
      ["program", "Program"],
      ["section", "Section"],
      ["adviser", "Practicum adviser"],
    ],
  },
  {
    title: "Attendance credit policy",
    fields: [
      ["hours", "Required training hours", "number"],
      ["breakDefault", "Default noon break (minutes)", "number"],
      ["dailyCap", "Daily credit cap (hours)", "number"],
      ["weekends", "Allow weekend credit", "checkbox"],
    ],
  },
  {
    title: "Public introduction",
    fields: [["publicPlacement", "Public placement description", "textarea"]],
  },
];
export function Company() {
  const { state, update } = useStore();
  const [message, setMessage] = useState("");
  const [logoName, setLogoName] = useState("");
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Profile>({ resolver: zodResolver(schema), defaultValues: state.profile });
  return (
    <>
      <Heading
        title="Company & practicum"
        description="Manage your placement profile and attendance credit policy."
      />
      <form
        className="grid gap-4"
        noValidate
        onSubmit={handleSubmit((profile) => {
          try {
            update((s) => ({ ...s, profile }), {
              action: "Updated",
              entity: "Settings",
              record: "Practicum profile",
              summary: "Saved company and practicum settings.",
              before: state.profile,
              after: profile,
            });
            setMessage("Practicum settings saved.");
          } catch (err) {
            setMessage((err as Error).message);
          }
        })}
      >
        {groups.map((g) => (
          <section className={`${panel} p-5`} key={g.title}>
            <h2 className="mb-4 text-lg font-bold">{g.title}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {g.fields.map(([k, label, type]) => (
                <Field key={k} label={label} error={errors[k]?.message}>
                  {type === "textarea" ? (
                    <textarea rows={3} className={field} {...register(k)} />
                  ) : type === "checkbox" ? (
                    <input className="size-5" type="checkbox" {...register(k)} />
                  ) : (
                    <input
                      className={field}
                      type={type ?? "text"}
                      {...register(k, { valueAsNumber: type === "number" })}
                    />
                  )}
                </Field>
              ))}
              {g.title === "Company and placement" && (
                <Field label={logoName || "Or select a logo file (up to 650 KB)"}>
                  <input
                    className={field}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (
                        f.size > 650000 ||
                        !["image/jpeg", "image/png", "image/webp"].includes(f.type)
                      ) {
                        setMessage("Choose a JPEG, PNG, or WebP logo up to 650 KB.");
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        setValue("logo", String(reader.result));
                        setLogoName(f.name);
                        setMessage("Logo selected. Save settings to persist it.");
                      };
                      reader.readAsDataURL(f);
                    }}
                  />
                </Field>
              )}
            </div>
          </section>
        ))}
        {Object.keys(errors).length > 0 && (
          <Notice>Review the highlighted fields before saving.</Notice>
        )}
        {message && <Notice>{message}</Notice>}
        <Button className="w-fit" type="submit" variant="primary">
          Save settings
        </Button>
      </form>
    </>
  );
}
export function Account() {
  const { state, role, signOut, dark, toggleTheme } = useStore();
  return (
    <>
      <Heading title="Account" description="Profile and browser-local preferences." />
      <div className={`${panel} grid max-w-lg gap-4 p-5`}>
        <div>
          <h2 className="text-lg font-bold">
            {role === "student"
              ? state.profile.student
              : state.adviserAccount?.name || state.profile.adviser}
          </h2>
          <p className="text-muted">
            {role === "student" ? "Student / Owner" : "Practicum Adviser"}
          </p>
        </div>
        <Notice>
          Demo sessions are stored in this browser. Do not use real credentials or confidential
          evidence.
        </Notice>
        <div className="flex flex-wrap gap-3">
          <Button onClick={toggleTheme}>Use {dark ? "light" : "dark"} theme</Button>
          <Button onClick={signOut}>Sign out</Button>
        </div>
      </div>
    </>
  );
}

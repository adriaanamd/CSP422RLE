import { useState, type ChangeEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Field, Heading, Notice, field, panel } from "../../components/ui";
import { backendApi } from "../../services/api";
import { useStore } from "../../services/store";
import type { Profile } from "../../types/domain";

const companySchema = z
  .object({
    company: z.string().trim().max(150),
    logo: z
      .string()
      .max(900000)
      .refine(
        (value) =>
          !value ||
          /^https?:\/\//i.test(value) ||
          /^data:image\/(?:jpeg|png|webp);base64,/.test(value),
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
    hours: z.number().int().min(1).max(5000),
    breakDefault: z.number().int().min(0).max(240),
    dailyCap: z.number().min(1).max(24),
    weekends: z.boolean(),
    publicPlacement: z.string().trim().min(15).max(600),
  })
  .refine((value) => !value.start || !value.end || value.end >= value.start, {
    path: ["end"],
    message: "End date must not precede start date.",
  });

const studentSchema = z.object({
  student: z.string().trim().min(3, "Student name must be at least 3 characters.").max(150),
  studentId: z.string().trim().max(100),
  program: z.string().trim().min(3, "Program must be at least 3 characters.").max(150),
  section: z.string().trim().max(100),
});

type CompanyFormValues = z.infer<typeof companySchema>;
type StudentFormValues = z.infer<typeof studentSchema>;
type FieldType = "date" | "number" | "checkbox" | "textarea";
type CompanyField = [keyof CompanyFormValues, string, FieldType?];
type StudentField = [keyof StudentFormValues, string];
type FieldGroup = {
  title: string;
  fields: CompanyField[];
};

const groups: FieldGroup[] = [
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

const studentFields: StudentField[] = [
  ["student", "Student name"],
  ["studentId", "Student ID"],
  ["program", "Program"],
  ["section", "Section"],
];

const validLogoTypes = ["image/jpeg", "image/png", "image/webp"];

function isValidLogo(file: File): boolean {
  return file.size <= 650000 && validLogoTypes.includes(file.type);
}

function toCompanyValues(profile: Profile): CompanyFormValues {
  return {
    company: profile.company,
    logo: profile.logo,
    address: profile.address,
    department: profile.department,
    position: profile.position,
    supervisor: profile.supervisor,
    designation: profile.designation,
    contact: profile.contact,
    start: profile.start,
    end: profile.end,
    hours: profile.hours,
    breakDefault: profile.breakDefault,
    dailyCap: profile.dailyCap,
    weekends: profile.weekends,
    publicPlacement: profile.publicPlacement,
  };
}

function toStudentValues(profile: Profile): StudentFormValues {
  return {
    student: profile.student,
    studentId: profile.studentId,
    program: profile.program,
    section: profile.section,
  };
}

export function Company() {
  const { state, mutateState } = useStore();
  const [message, setMessage] = useState("");
  const [logoName, setLogoName] = useState("");

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CompanyFormValues>({
    resolver: zodResolver(companySchema),
    values: toCompanyValues(state.profile),
  });

  async function saveProfile(values: CompanyFormValues): Promise<void> {
    try {
      const res = await backendApi.settings.updateProfile({
        ...state.profile,
        ...values,
      });
      mutateState((currentState) => ({
        ...currentState,
        profile: res.profile,
        audit: [res.auditEvent, ...currentState.audit],
      }));
      setMessage("Practicum settings saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Settings could not be saved.");
    }
  }

  function handleLogoChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!isValidLogo(file)) {
      setMessage("Choose a JPEG, PNG, or WebP logo up to 650 KB.");
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setValue("logo", String(reader.result));
      setLogoName(file.name);
      setMessage("Logo selected. Save settings to persist it.");
    };

    reader.readAsDataURL(file);
  }

  return (
    <>
      <Heading
        title="Company & practicum"
        description="Manage your placement profile and attendance credit policy."
      />

      <form className="grid gap-4" noValidate onSubmit={handleSubmit(saveProfile)}>
        {groups.map((group) => (
          <section className={`${panel} p-4 sm:p-5`} key={group.title}>
            <h2 className="mb-4 text-lg font-bold">{group.title}</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              {group.fields.map(([key, label, type]) =>
                type === "checkbox" ? (
                  <label
                    key={key}
                    className="flex min-h-11 cursor-pointer items-center gap-3 font-medium sm:self-end"
                  >
                    <input className="size-5 shrink-0" type="checkbox" {...register(key)} />
                    <span>{label}</span>
                  </label>
                ) : (
                  <Field key={key} label={label} error={errors[key]?.message}>
                    {type === "textarea" ? (
                      <textarea rows={3} className={field} {...register(key)} />
                    ) : (
                      <input
                        className={field}
                        type={type ?? "text"}
                        {...register(key, { valueAsNumber: type === "number" })}
                      />
                    )}
                  </Field>
                ),
              )}

              {group.title === "Company and placement" && (
                <Field label={logoName || "Or select a logo file (up to 650 KB)"}>
                  <input
                    className={field}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleLogoChange}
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

        <Button className="w-full sm:w-fit" type="submit" variant="primary" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Save settings"}
        </Button>
      </form>
    </>
  );
}

export function Account() {
  const { state, role, mutateState, signOut, dark, toggleTheme } = useStore();
  const [message, setMessage] = useState("");
  const displayName =
    role === "student"
      ? state.profile.student
      : state.adviserAccount?.name || state.profile.adviser;
  const roleLabel = role === "student" ? "Student / Owner" : "Practicum Adviser";

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentSchema),
    values: toStudentValues(state.profile),
  });

  async function saveStudentProfile(values: StudentFormValues): Promise<void> {
    setMessage("");
    try {
      const res = await backendApi.settings.updateProfile({
        ...state.profile,
        ...values,
      });
      mutateState((currentState) => ({
        ...currentState,
        profile: res.profile,
        audit: [res.auditEvent, ...currentState.audit],
      }));
      setMessage("Student profile saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Student profile could not be saved.");
    }
  }

  return (
    <>
      <Heading
        title="Account"
        description={
          role === "student"
            ? "Student profile and workspace preferences."
            : "Profile and browser-local preferences."
        }
      />

      <div className="grid max-w-2xl gap-4">
        {role === "student" && (
          <form
            className={`${panel} grid gap-4 p-4 sm:p-5`}
            noValidate
            onSubmit={handleSubmit(saveStudentProfile)}
          >
            <h2 className="text-lg font-bold">Student profile</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              {studentFields.map(([key, label]) => (
                <Field key={key} label={label} error={errors[key]?.message}>
                  <input className={field} type="text" {...register(key)} />
                </Field>
              ))}
            </div>

            {Object.keys(errors).length > 0 && (
              <Notice>Review the highlighted fields before saving.</Notice>
            )}

            {message && <Notice>{message}</Notice>}

            <Button
              className="w-full sm:w-fit"
              type="submit"
              variant="primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Saving…" : "Save student profile"}
            </Button>
          </form>
        )}

        <div className={`${panel} grid gap-4 p-4 sm:p-5`}>
          <div>
            <h2 className="text-lg font-bold">{displayName}</h2>
            <p className="text-muted">{roleLabel}</p>
          </div>

          <Notice>
            Demo sessions are stored in this browser. Do not use real credentials or confidential
            evidence.
          </Notice>

          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:gap-3">
            <Button onClick={toggleTheme}>Use {dark ? "light" : "dark"} theme</Button>
            <Button onClick={signOut}>Sign out</Button>
          </div>
        </div>
      </div>
    </>
  );
}

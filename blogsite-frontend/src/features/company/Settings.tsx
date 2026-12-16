import { useState, type ChangeEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Field, Heading, Notice, field, panel } from "../../components/ui";
import { backendApi } from "../../services/api";
import { useStore } from "../../services/store";
import type { Profile } from "../../types/domain";

const schema = z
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
  .refine((value) => !value.start || !value.end || value.end >= value.start, {
    path: ["end"],
    message: "End date must not precede start date.",
  });

type FieldType = "date" | "number" | "checkbox" | "textarea";
type ProfileField = [keyof Profile, string, FieldType?];
type FieldGroup = {
  title: string;
  fields: ProfileField[];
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

const validLogoTypes = ["image/jpeg", "image/png", "image/webp"];

function isValidLogo(file: File): boolean {
  return file.size <= 650000 && validLogoTypes.includes(file.type);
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
  } = useForm<Profile>({
    resolver: zodResolver(schema),
    values: state.profile,
  });

  async function saveProfile(profile: Profile): Promise<void> {
    try {
      const res = await backendApi.settings.updateProfile(profile);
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
          <section className={`${panel} p-5`} key={group.title}>
            <h2 className="mb-4 text-lg font-bold">{group.title}</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              {group.fields.map(([key, label, type]) => (
                <Field key={key} label={label} error={errors[key]?.message}>
                  {type === "textarea" ? (
                    <textarea rows={3} className={field} {...register(key)} />
                  ) : type === "checkbox" ? (
                    <input className="size-5" type="checkbox" {...register(key)} />
                  ) : (
                    <input
                      className={field}
                      type={type ?? "text"}
                      {...register(key, { valueAsNumber: type === "number" })}
                    />
                  )}
                </Field>
              ))}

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

        <Button className="w-fit" type="submit" variant="primary" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Save settings"}
        </Button>
      </form>
    </>
  );
}

export function Account() {
  const { state, role, signOut, dark, toggleTheme } = useStore();
  const displayName =
    role === "student"
      ? state.profile.student
      : state.adviserAccount?.name || state.profile.adviser;
  const roleLabel = role === "student" ? "Student / Owner" : "Practicum Adviser";

  return (
    <>
      <Heading title="Account" description="Profile and browser-local preferences." />

      <div className={`${panel} grid max-w-lg gap-4 p-5`}>
        <div>
          <h2 className="text-lg font-bold">{displayName}</h2>
          <p className="text-muted">{roleLabel}</p>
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

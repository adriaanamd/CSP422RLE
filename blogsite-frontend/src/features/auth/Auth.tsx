import { useState, type FormEvent, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button, Field, Notice, field, panel } from "../../components/ui";
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "../../lib/navigation";
import { useStore } from "../../services/store";
import type { Invitation, Role } from "../../types/domain";

export const demo = {
  student: {
    email: "student@ojt.demo",
    password: "Student123!",
  },
  adviser: {
    email: "adviser@ojt.demo",
    password: "Adviser123!",
  },
};

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(8, "Enter at least 8 characters."),
});

const registerSchema = loginSchema
  .extend({
    name: z.string().trim().min(3, "Enter your full name."),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    path: ["confirm"],
    message: "Passwords must match.",
  });

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

export function inviteValid(invitation?: Invitation): boolean {
  return Boolean(
    invitation?.status === "Pending" && Date.now() - Date.parse(invitation.created) < 7 * 86400000,
  );
}

async function hashPassword(password: string): Promise<string> {
  const encoded = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest("SHA-256", encoded);

  return Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function Guard({ owner = false, children }: { owner?: boolean; children?: ReactNode }) {
  const { role } = useStore();
  const location = useLocation();

  if (!role) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (owner && role !== "student") {
    return <Navigate to="/dashboard" replace />;
  }

  return children ?? <Outlet />;
}

export function Login() {
  const { state, signIn } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [message, setMessage] = useState("");

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  async function submitLogin({ email, password }: LoginValues): Promise<void> {
    setMessage("");

    const normalizedEmail = email.toLowerCase();
    const role = (Object.keys(demo) as Role[]).find(
      (candidate) =>
        demo[candidate].email === normalizedEmail && demo[candidate].password === password,
    );
    const from = (location.state as { from?: string } | undefined)?.from;

    if (role) {
      signIn(role);
      navigate(from || "/dashboard");
      return;
    }

    const hasAcceptedInvitation =
      state.invitation?.status === "Accepted" && state.adviserAccount?.email === normalizedEmail;
    const passwordMatches =
      hasAcceptedInvitation &&
      state.adviserAccount?.passwordHash === (await hashPassword(password));

    if (passwordMatches) {
      signIn("adviser", true);
      navigate("/dashboard");
      return;
    }

    setMessage("Email or password is incorrect, or the invitation was revoked.");
  }

  return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <div className={`${panel} p-6 sm:p-8`}>
        <h1 className="text-3xl font-extrabold tracking-tight">Sign in</h1>
        <p className="mt-2 mb-5 text-muted">Open the private practicum workspace.</p>

        <Notice>
          Prototype authentication only. Accounts, role guards, and workspace data are simulated in
          this browser.
        </Notice>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {(Object.keys(demo) as Role[]).map((role) => (
            <Button
              key={role}
              onClick={() => {
                setValue("email", demo[role].email);
                setValue("password", demo[role].password);
                setMessage("");
              }}
            >
              {role === "student" ? "Student demo" : "Adviser demo"}
            </Button>
          ))}
        </div>

        <form onSubmit={handleSubmit(submitLogin)} noValidate className="mt-5 grid gap-4">
          <Field label="Email" error={errors.email?.message}>
            <input className={field} type="email" autoComplete="username" {...register("email")} />
          </Field>

          <Field label="Password" error={errors.password?.message}>
            <input
              className={field}
              type="password"
              autoComplete="current-password"
              {...register("password")}
            />
          </Field>

          {message && <Notice>{message}</Notice>}

          <Button type="submit" variant="primary" disabled={isSubmitting}>
            {isSubmitting ? "Signing in…" : "Sign in to workspace"}
          </Button>
        </form>

        <p className="mt-5 text-muted">
          Invited adviser?{" "}
          <Link className="font-semibold text-accent underline" to="/register">
            Register with an invitation
          </Link>
        </p>
      </div>
    </main>
  );
}

export function Register() {
  const { state, update, signIn } = useStore();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [verified, setVerified] = useState(false);
  const invitation = state.invitation;
  const valid = inviteValid(invitation) && invitation?.token === params.get("invite");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: valid ? invitation?.email : "",
    },
  });

  async function submitRegistration(values: RegisterValues): Promise<void> {
    if (!valid || !invitation || values.email.toLowerCase() !== invitation.email) {
      setMessage("Use the email address named in your active invitation.");
      return;
    }

    if (!verified) {
      setMessage("Simulate email verification before registering.");
      return;
    }

    const passwordHash = await hashPassword(values.password);

    update((currentState) => {
      if (
        !inviteValid(currentState.invitation) ||
        currentState.invitation?.token !== invitation.token
      ) {
        throw Error("Invitation no longer available.");
      }

      return {
        ...currentState,
        invitation: {
          ...invitation,
          status: "Accepted" as const,
        },
        adviserAccount: {
          email: values.email.toLowerCase(),
          name: values.name,
          passwordHash,
        },
        audit: [
          {
            id: crypto.randomUUID(),
            date: new Date().toISOString(),
            actor: values.name,
            action: "Accepted",
            entity: "Invitation",
            record: invitation.email,
            summary: "Adviser registered with simulated email verification.",
          },
          ...currentState.audit,
        ],
      };
    });

    signIn("adviser", true);
    navigate("/dashboard");
  }

  function handleRegistrationSubmit(event: FormEvent<HTMLFormElement>): void {
    void handleSubmit(submitRegistration)(event).catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Registration failed.");
    });
  }

  return (
    <main className="mx-auto max-w-lg px-5 py-12">
      <div className={`${panel} p-6 sm:p-8`}>
        <h1 className="mb-4 text-3xl font-extrabold">Adviser registration</h1>

        {!valid ? (
          <>
            <Notice>
              An active invitation link is required. Links expire after seven days and only work in
              the browser where they were generated.
            </Notice>
            <Link
              to="/login"
              className="mt-4 inline-flex min-h-11 items-center font-semibold text-accent"
            >
              Back to sign in
            </Link>
          </>
        ) : (
          <form className="grid gap-4" noValidate onSubmit={handleRegistrationSubmit}>
            <Notice>Simulated email verification. No email is sent.</Notice>

            {(
              [
                ["email", "Email", "email"],
                ["name", "Full name", "text"],
                ["password", "Password", "password"],
                ["confirm", "Confirm password", "password"],
              ] as const
            ).map(([key, label, type]) => (
              <Field key={key} label={label} error={errors[key]?.message}>
                <input type={type} className={field} {...register(key)} />
              </Field>
            ))}

            <Button aria-pressed={verified} onClick={() => setVerified(true)}>
              {verified ? "Email verified for demo" : "Simulate email verification"}
            </Button>

            {message && <Notice>{message}</Notice>}

            <Button type="submit" variant="primary" disabled={isSubmitting}>
              Create adviser account
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}

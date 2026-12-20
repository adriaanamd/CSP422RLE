import { useEffect, useState, type FormEvent, type ReactNode } from "react";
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
import { backendApi } from "../../services/api";
import { useStore } from "../../services/store";
import type { Invitation } from "../../types/domain";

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
  if (!invitation || invitation.status !== "Pending") {
    return false;
  }
  const expiresMs = invitation.expiresAt
    ? Date.parse(invitation.expiresAt)
    : Date.parse(invitation.created) + 7 * 86400000;
  return expiresMs > Date.now();
}

export function Guard({ owner = false, children }: { owner?: boolean; children?: ReactNode }) {
  const { role, ready } = useStore();
  const location = useLocation();

  if (!ready) {
    return (
      <main className="mx-auto max-w-lg px-5 py-12">
        <Notice>Verifying encrypted workspace session…</Notice>
      </main>
    );
  }

  if (!role) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (owner && role !== "student") {
    return <Navigate to="/dashboard" replace />;
  }

  return children ?? <Outlet />;
}

export function Login() {
  const { completeAuth } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [message, setMessage] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  async function submitLogin({ email, password }: LoginValues): Promise<void> {
    setMessage("");
    const from = (location.state as { from?: string } | undefined)?.from;

    try {
      const res = await backendApi.auth.login(email.trim().toLowerCase(), password);
      await completeAuth(res.role);
      navigate(from || "/dashboard");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Email or password is incorrect, or the invitation was revoked.",
      );
    }
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-6 sm:px-5 sm:py-12">
      <div className={`${panel} p-5 sm:p-8`}>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Sign in</h1>
        <p className="mt-2 mb-5 text-muted">Open the private practicum workspace.</p>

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

        <p className="mt-4 text-muted">
          Invited adviser?{" "}
          <Link
            className="inline-flex min-h-11 items-center font-semibold text-accent underline"
            to="/register"
          >
            Register with an invitation
          </Link>
        </p>
      </div>
    </main>
  );
}

export function Register() {
  const { completeAuth } = useStore();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const token = params.get("invite") ?? "";
  const [verification, setVerification] = useState<{ token: string; valid: boolean } | null>(null);
  const checking = Boolean(token) && verification?.token !== token;
  const valid = Boolean(token) && verification?.token === token && verification.valid;

  useEffect(() => {
    if (!token) {
      return;
    }

    let active = true;
    void backendApi.auth
      .verifyInvitation(token)
      .then((res) => {
        if (active) {
          setVerification({ token, valid: res.valid });
        }
      })
      .catch(() => {
        if (active) {
          setVerification({ token, valid: false });
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
  });

  async function submitRegistration(values: RegisterValues): Promise<void> {
    setMessage("");
    const res = await backendApi.auth.registerAdviser({
      token,
      email: values.email.trim().toLowerCase(),
      name: values.name.trim(),
      password: values.password,
    });
    await completeAuth(res.role);
    navigate("/dashboard");
  }

  function handleRegistrationSubmit(event: FormEvent<HTMLFormElement>): void {
    void handleSubmit(submitRegistration)(event).catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Registration failed.");
    });
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-6 sm:px-5 sm:py-12">
      <div className={`${panel} p-5 sm:p-8`}>
        <h1 className="mb-4 text-2xl font-extrabold sm:text-3xl">Adviser registration</h1>

        {checking ? (
          <Notice>Checking invitation status…</Notice>
        ) : !valid ? (
          <>
            <Notice>
              An active invitation link is required. Links expire after seven days and can only be
              used once with the invited email address.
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
            <Notice>
              Register using the exact email address named in your single-use adviser invitation.
            </Notice>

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

            {message && <Notice>{message}</Notice>}

            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? "Creating account…" : "Create adviser account"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { seed } from "../mocks/seed";
import type { Audit, Role, State } from "../types/domain";
export interface DemoRepository {
  read(): State;
  write(state: State): void;
}
const key = "ojt-journey-v1";
export const repository: DemoRepository = {
  read() {
    try {
      const v = typeof window === "undefined" ? null : localStorage.getItem(key);
      return v ? JSON.parse(v) : seed();
    } catch {
      return seed();
    }
  },
  write(state) {
    if (typeof window !== "undefined") localStorage.setItem(key, JSON.stringify(state));
  },
};
type Update = (
  apply: (state: State) => State,
  event?: Omit<Audit, "id" | "date" | "actor">,
) => void;
type Session = { role: Role; invited?: boolean };
function readSession(): Session | null {
  try {
    return typeof window === "undefined"
      ? null
      : JSON.parse(localStorage.getItem("ojt-session") || "null");
  } catch {
    return null;
  }
}
export function hasStoredWorkspaceSession() {
  const session = readSession();
  if (!session?.role) return false;
  if (session.invited && repository.read().invitation?.status !== "Accepted") return false;
  return true;
}
const Ctx = createContext<{
  state: State;
  update: Update;
  role: Role | null;
  signIn: (role: Role, invited?: boolean) => void;
  signOut: () => void;
  dark: boolean;
  toggleTheme: () => void;
} | null>(null);
export function RootStore({ children }: { children: ReactNode }) {
  const [state, setState] = useState(repository.read);
  const [session, setSession] = useState<Session | null>(readSession);
  const [dark, setDark] = useState(
    () => typeof window !== "undefined" && localStorage.getItem("ojt-theme") === "dark",
  );
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  const role =
    session?.invited && state.invitation?.status !== "Accepted" ? null : (session?.role ?? null);
  const update: Update = (apply, event) => {
    const next = apply(repository.read());
    if (event) {
      if (role !== "student") throw Error("This action is available to the student only.");
      next.audit = [
        {
          ...event,
          id: crypto.randomUUID(),
          date: new Date().toISOString(),
          actor: state.profile.student,
        },
        ...next.audit,
      ];
    }
    repository.write(next);
    setState(next);
  };
  return (
    <Ctx.Provider
      value={{
        state,
        update,
        role,
        dark,
        toggleTheme: () => {
          if (typeof window !== "undefined")
            localStorage.setItem("ojt-theme", dark ? "light" : "dark");
          setDark(!dark);
        },
        signIn: (role, invited) => {
          const s = { role, invited };
          if (typeof window !== "undefined") localStorage.setItem("ojt-session", JSON.stringify(s));
          setSession(s);
        },
        signOut: () => {
          if (typeof window !== "undefined") localStorage.removeItem("ojt-session");
          setSession(null);
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw Error("Missing store");
  return v;
}

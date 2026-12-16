import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { seed } from "../mocks/seed";
import type { Audit, Role, State } from "../types/domain";

const repositoryKey = "ojt-journey-v1";
const sessionKey = "ojt-session";
const themeKey = "ojt-theme";

export interface DemoRepository {
  read(): State;
  write(state: State): void;
}

type Update = (
  apply: (state: State) => State,
  event?: Omit<Audit, "id" | "date" | "actor">,
) => void;

type Session = {
  role: Role;
  invited?: boolean;
};

type StoreValue = {
  state: State;
  update: Update;
  role: Role | null;
  signIn: (role: Role, invited?: boolean) => void;
  signOut: () => void;
  dark: boolean;
  toggleTheme: () => void;
};

export const repository: DemoRepository = {
  read() {
    try {
      const stored = typeof window === "undefined" ? null : localStorage.getItem(repositoryKey);

      return stored ? JSON.parse(stored) : seed();
    } catch {
      return seed();
    }
  },

  write(state) {
    if (typeof window !== "undefined") {
      localStorage.setItem(repositoryKey, JSON.stringify(state));
    }
  },
};

function readSession(): Session | null {
  try {
    if (typeof window === "undefined") {
      return null;
    }

    return JSON.parse(localStorage.getItem(sessionKey) || "null");
  } catch {
    return null;
  }
}

export function hasStoredWorkspaceSession(): boolean {
  const session = readSession();

  if (!session?.role) {
    return false;
  }

  if (session.invited && repository.read().invitation?.status !== "Accepted") {
    return false;
  }

  return true;
}

const StoreContext = createContext<StoreValue | null>(null);

function writeSession(session: Session | null): void {
  if (typeof window === "undefined") {
    return;
  }

  if (session) {
    localStorage.setItem(sessionKey, JSON.stringify(session));
    return;
  }

  localStorage.removeItem(sessionKey);
}

export function RootStore({ children }: { children: ReactNode }) {
  const [state, setState] = useState(repository.read);
  const [session, setSession] = useState<Session | null>(readSession);
  const [dark, setDark] = useState(
    () => typeof window !== "undefined" && localStorage.getItem(themeKey) === "dark",
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const role =
    session?.invited && state.invitation?.status !== "Accepted" ? null : (session?.role ?? null);

  const update: Update = (apply, event) => {
    const next = apply(repository.read());

    if (event) {
      if (role !== "student") {
        throw Error("This action is available to the student only.");
      }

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

  const toggleTheme = () => {
    const nextTheme = dark ? "light" : "dark";

    if (typeof window !== "undefined") {
      localStorage.setItem(themeKey, nextTheme);
    }

    setDark(!dark);
  };

  const signIn = (nextRole: Role, invited = false) => {
    const nextSession = { role: nextRole, invited };

    writeSession(nextSession);
    setSession(nextSession);
  };

  const signOut = () => {
    writeSession(null);
    setSession(null);
  };

  const value: StoreValue = {
    state,
    update,
    role,
    dark,
    toggleTheme,
    signIn,
    signOut,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const value = useContext(StoreContext);

  if (!value) {
    throw Error("Missing store");
  }

  return value;
}

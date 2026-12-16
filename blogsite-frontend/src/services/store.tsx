import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Profile, Role, State } from "../types/domain";
import { backendApi, getSealedSessionToken, setSealedSessionToken } from "./api";

const themeKey = "ojt-theme";

const emptyProfile: Profile = {
  company: "",
  logo: "",
  address: "",
  department: "",
  position: "",
  supervisor: "",
  designation: "",
  contact: "",
  start: "",
  end: "",
  student: "",
  studentId: "",
  program: "",
  section: "",
  adviser: "",
  hours: 400,
  breakDefault: 60,
  dailyCap: 8,
  weekends: false,
  publicPlacement: "",
};

const emptyState: State = {
  days: [],
  posts: [],
  comments: [],
  profile: emptyProfile,
  audit: [],
  reacted: [],
};

type StoreValue = {
  state: State;
  role: Role | null;
  ready: boolean;
  mutateState: (apply: (current: State) => State) => void;
  refreshWorkspace: () => Promise<void>;
  completeAuth: (role: Role) => Promise<void>;
  signOut: () => Promise<void>;
  dark: boolean;
  toggleTheme: () => void;
};

export function hasStoredWorkspaceSession(): boolean {
  return Boolean(getSealedSessionToken());
}

const StoreContext = createContext<StoreValue | null>(null);

export function RootStore({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(emptyState);
  const [role, setRole] = useState<Role | null>(null);
  const [ready, setReady] = useState(false);
  const [dark, setDark] = useState(
    () => typeof window !== "undefined" && localStorage.getItem(themeKey) === "dark",
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const loadPublic = useCallback(async () => {
    try {
      const pub = await backendApi.workspace.getPublicBundle();
      setRole(null);
      setState({
        ...emptyState,
        profile: {
          ...emptyProfile,
          ...pub.publicProfile,
        },
        posts: pub.posts,
        comments: pub.comments,
        reacted: pub.reacted,
      });
    } catch {
      setRole(null);
      setState(emptyState);
    }
  }, []);

  const refreshWorkspace = useCallback(async () => {
    const token = getSealedSessionToken();
    if (!token) {
      await loadPublic();
      return;
    }

    try {
      const bundle = await backendApi.workspace.getDashboardBundle();
      setRole(bundle.role);
      setState({
        days: bundle.days ?? [],
        posts: bundle.posts ?? [],
        comments: bundle.comments ?? [],
        profile: bundle.profile ?? emptyProfile,
        invitation: bundle.invitation,
        adviserAccount: bundle.adviserAccount,
        audit: bundle.audit ?? [],
        reacted: bundle.reacted ?? [],
      });
    } catch {
      setSealedSessionToken(undefined);
      await loadPublic();
    }
  }, [loadPublic]);

  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => refreshWorkspace())
      .finally(() => {
        if (active) {
          setReady(true);
        }
      });
    return () => {
      active = false;
    };
  }, [refreshWorkspace]);

  const mutateState = useCallback((apply: (current: State) => State) => {
    setState((current) => apply(current));
  }, []);

  const completeAuth = useCallback(
    async (nextRole: Role) => {
      setRole(nextRole);
      await refreshWorkspace();
    },
    [refreshWorkspace],
  );

  const signOut = useCallback(async () => {
    const token = getSealedSessionToken();
    setSealedSessionToken(undefined);
    setRole(null);
    setState(emptyState);
    if (token) {
      void backendApi.auth.logoutWithToken(token).catch(() => {});
    }
    void loadPublic();
  }, [loadPublic]);

  const toggleTheme = useCallback(() => {
    setDark((prev) => {
      const nextTheme = prev ? "light" : "dark";
      if (typeof window !== "undefined") {
        localStorage.setItem(themeKey, nextTheme);
      }
      return !prev;
    });
  }, []);

  const value: StoreValue = {
    state,
    role,
    ready,
    mutateState,
    refreshWorkspace,
    completeAuth,
    signOut,
    dark,
    toggleTheme,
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

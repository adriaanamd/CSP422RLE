import type {
  AdviserAccount,
  Audit,
  Comment,
  Day,
  Evidence,
  Invitation,
  Post,
  Profile,
  Role,
} from "../types/domain";
import { callEdge } from "./transport";

const SESSION_KEY = "ojt-sealed-session";
const VISITOR_KEY = "ojt-visitor-id";

export function getSealedSessionToken(): string | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  return localStorage.getItem(SESSION_KEY) || undefined;
}

export function setSealedSessionToken(token?: string): void {
  if (typeof window === "undefined") {
    return;
  }
  if (token) {
    localStorage.setItem(SESSION_KEY, token);
    return;
  }
  localStorage.removeItem(SESSION_KEY);
}

export function getVisitorId(): string | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }
  let id = localStorage.getItem(VISITOR_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, id);
  }
  return id;
}

export interface AuthResponse {
  sessionToken: string;
  role: Role;
  userId: string;
  displayName: string;
  email: string;
}

export interface DashboardBundle {
  role: Role;
  profile: Profile;
  days: Day[];
  posts: Post[];
  comments: Comment[];
  reacted: string[];
  audit: Audit[];
  invitation?: Invitation;
  adviserAccount?: AdviserAccount;
  sessionToken?: string;
}

export interface PublicBundle {
  publicProfile: Pick<Profile, "student" | "program" | "publicPlacement">;
  posts: Post[];
  comments: Comment[];
  reacted: string[];
}

export const backendApi = {
  auth: {
    async login(email: string, password: string): Promise<AuthResponse> {
      const res = await callEdge<
        { action: "login"; email: string; password: string },
        AuthResponse
      >("auth", { action: "login", email, password });
      setSealedSessionToken(res.sessionToken);
      return res;
    },

    async verifyInvitation(token: string): Promise<{ valid: boolean }> {
      return callEdge("auth", { action: "verify-invitation", token });
    },

    async registerAdviser(input: {
      token: string;
      email: string;
      name: string;
      password: string;
    }): Promise<AuthResponse> {
      const res = await callEdge<
        {
          action: "register-adviser";
          token: string;
          email: string;
          name: string;
          password: string;
        },
        AuthResponse
      >("auth", { action: "register-adviser", ...input });
      setSealedSessionToken(res.sessionToken);
      return res;
    },

    async checkSession(): Promise<{
      valid: boolean;
      role: Role;
      userId: string;
      displayName: string;
      email: string;
      sessionToken?: string;
    }> {
      const sessionToken = getSealedSessionToken();
      const res = await callEdge<
        { action: "session"; sessionToken?: string },
        {
          valid: boolean;
          role: Role;
          userId: string;
          displayName: string;
          email: string;
          sessionToken?: string;
        }
      >("auth", { action: "session", sessionToken });
      if (res.sessionToken) {
        setSealedSessionToken(res.sessionToken);
      }
      return res;
    },

    async logout(): Promise<void> {
      const sessionToken = getSealedSessionToken();
      try {
        if (sessionToken) {
          await callEdge("auth", { action: "logout", sessionToken });
        }
      } finally {
        setSealedSessionToken(undefined);
      }
    },

    async logoutWithToken(sessionToken: string): Promise<void> {
      await callEdge("auth", { action: "logout", sessionToken });
    },
  },

  workspace: {
    getPublicBundle(): Promise<PublicBundle> {
      return callEdge("workspace", {
        action: "public-bundle",
        visitorId: getVisitorId(),
      });
    },

    async getDashboardBundle(): Promise<DashboardBundle> {
      const res = await callEdge<
        { action: "dashboard-bundle"; sessionToken?: string; visitorId?: string },
        DashboardBundle
      >("workspace", {
        action: "dashboard-bundle",
        sessionToken: getSealedSessionToken(),
        visitorId: getVisitorId(),
      });
      if (res.sessionToken) {
        setSealedSessionToken(res.sessionToken);
      }
      return res;
    },
  },

  attendance: {
    clockIn(inImage: Evidence, reportedAt: string): Promise<{ day: Day; auditEvent: Audit }> {
      return callEdge("attendance", {
        action: "clock-in",
        sessionToken: getSealedSessionToken(),
        reportedAt,
        inImage,
      });
    },

    clockOut(input: {
      dayId: string;
      expectedVersion: number;
      outAt: string;
      noon: boolean;
      breakMinutes: number;
      other: number;
      outImage: Evidence;
    }): Promise<{ day: Day; auditEvent: Audit }> {
      return callEdge("attendance", {
        action: "clock-out",
        sessionToken: getSealedSessionToken(),
        ...input,
      });
    },

    correct(input: {
      dayId: string;
      expectedVersion: number;
      inAt: string;
      outAt: string;
      incomplete: boolean;
      noon: boolean | null;
      breakMinutes: number;
      other: number;
      reason: string;
      inImage?: Evidence;
      outImage?: Evidence;
    }): Promise<{ day: Day; auditEvent: Audit }> {
      return callEdge("attendance", {
        action: "correct",
        sessionToken: getSealedSessionToken(),
        ...input,
      });
    },

    reconcile(input: {
      dayId: string;
      expectedVersion: number;
      credited: number;
      reference: string;
    }): Promise<{ day: Day; auditEvent: Audit }> {
      return callEdge("attendance", {
        action: "reconcile",
        sessionToken: getSealedSessionToken(),
        ...input,
      });
    },
  },

  evidence: {
    upload(input: {
      bytesBase64: string;
      mime: string;
      reported: string;
      revision: number;
      checksum: string;
    }): Promise<Evidence> {
      return callEdge("evidence", {
        action: "upload",
        sessionToken: getSealedSessionToken(),
        ...input,
      });
    },

    download(key: string): Promise<{ bytesBase64: string; mime: string; bytes: number }> {
      return callEdge("evidence", {
        action: "download",
        sessionToken: getSealedSessionToken(),
        key,
      });
    },

    cleanupOrphan(key: string): Promise<{ removed: boolean }> {
      return callEdge("evidence", {
        action: "cleanup-orphan",
        sessionToken: getSealedSessionToken(),
        key,
      });
    },
  },

  settings: {
    updateProfile(profile: Profile): Promise<{ profile: Profile; auditEvent: Audit }> {
      return callEdge("settings", {
        action: "update-profile",
        sessionToken: getSealedSessionToken(),
        profile,
      });
    },

    inviteAdviser(email: string): Promise<{ invitation: Invitation; auditEvent: Audit }> {
      return callEdge("settings", {
        action: "invite-adviser",
        sessionToken: getSealedSessionToken(),
        email,
      });
    },

    revokeAdviser(): Promise<{ invitation: Invitation; auditEvent: Audit }> {
      return callEdge("settings", {
        action: "revoke-adviser",
        sessionToken: getSealedSessionToken(),
      });
    },
  },

  vlog: {
    savePost(
      post: Omit<Post, "id" | "views" | "likes" | "plays" | "events"> & { id?: string },
    ): Promise<{ post: Post; auditEvent: Audit }> {
      return callEdge("vlog", {
        action: "save-post",
        sessionToken: getSealedSessionToken(),
        post,
      });
    },

    updatePostStatus(input: {
      postId: string;
      status?: Post["status"];
      pinned?: boolean;
      date?: string;
      auditAction: string;
    }): Promise<{ post: Post; auditEvent: Audit }> {
      return callEdge("vlog", {
        action: "update-post-status",
        sessionToken: getSealedSessionToken(),
        ...input,
      });
    },

    deletePost(postId: string): Promise<{ deletedId: string; auditEvent: Audit }> {
      return callEdge("vlog", {
        action: "delete-post",
        sessionToken: getSealedSessionToken(),
        postId,
      });
    },

    moderateComment(input: {
      commentId: string;
      status?: Comment["status"];
      delete?: boolean;
    }): Promise<{ comment?: Comment; deletedId?: string; auditEvent: Audit }> {
      return callEdge("vlog", {
        action: "moderate-comment",
        sessionToken: getSealedSessionToken(),
        ...input,
      });
    },

    recordView(postId: string): Promise<{ ok: boolean; date: string }> {
      return callEdge("vlog", {
        action: "record-view",
        postId,
        visitorId: getVisitorId(),
      });
    },

    toggleLike(postId: string): Promise<{ liked: boolean; date: string }> {
      return callEdge("vlog", {
        action: "toggle-like",
        postId,
        visitorId: getVisitorId(),
      });
    },

    recordPlay(postId: string): Promise<{ ok: boolean; date: string }> {
      return callEdge("vlog", {
        action: "record-play",
        postId,
        visitorId: getVisitorId(),
      });
    },

    submitComment(postId: string, name: string, text: string): Promise<{ comment: Comment }> {
      return callEdge("vlog", {
        action: "submit-comment",
        postId,
        name,
        text,
      });
    },
  },

  reports: {
    saveSnapshot(snapshot: {
      type: string;
      paper: "a4" | "long";
      start: string;
      end: string;
      include: boolean;
      days: Day[];
      profile: Profile;
      totals: { logged: number; credited: number };
      generated: string;
    }): Promise<{ id: string; saved: boolean }> {
      return callEdge("reports", {
        action: "save-snapshot",
        sessionToken: getSealedSessionToken(),
        snapshot,
      });
    },

    listSnapshots(): Promise<{ snapshots: unknown[] }> {
      return callEdge("reports", {
        action: "list-snapshots",
        sessionToken: getSealedSessionToken(),
      });
    },

    getLetterhead(): Promise<{
      bands: {
        header: { data: string; width: number; height: number };
        footer: { data: string; width: number; height: number };
      } | null;
    }> {
      return callEdge("reports", {
        action: "get-letterhead",
        sessionToken: getSealedSessionToken(),
      });
    },

    saveLetterhead(bands: {
      header: { data: string; width: number; height: number };
      footer: { data: string; width: number; height: number };
    }): Promise<{ saved: boolean }> {
      return callEdge("reports", {
        action: "save-letterhead",
        sessionToken: getSealedSessionToken(),
        bands,
      });
    },

    deleteLetterhead(): Promise<{ deleted: boolean }> {
      return callEdge("reports", {
        action: "delete-letterhead",
        sessionToken: getSealedSessionToken(),
      });
    },
  },
};

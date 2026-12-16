import type { SupabaseClient } from "npm:@supabase/supabase-js@2.49.1";
import { authenticateRequest } from "../_shared/auth.ts";
import { decryptAtRest } from "../_shared/crypto.ts";
import { handleEncryptedJson, HttpError, registerDenoServe } from "../_shared/http.ts";
import { getVisitorHash } from "../_shared/rate-limit.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import type { AttendanceDayPayload, PracticumProfilePayload } from "../_shared/validation.ts";

type WorkspaceRequest =
  | { action: "public-bundle"; visitorId?: string }
  | { action: "dashboard-bundle"; sessionToken?: string; visitorId?: string };

interface StoredPostPayload {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  cover: string;
  category: string;
  date: string;
  status: "Draft" | "Published" | "Archived";
  pinned: boolean;
  youtube: string;
}

interface StoredCommentPayload {
  id: string;
  postId: string;
  name: string;
  text: string;
  date: string;
  status: "Pending" | "Approved" | "Rejected";
}

async function hydratePosts(
  admin: SupabaseClient,
  practicumId: string,
  publishedOnly: boolean,
  visitorHash?: string,
) {
  let query = admin
    .from("posts")
    .select("id, status, pinned, payload_enc, updated_at")
    .eq("practicum_id", practicumId)
    .order("updated_at", { ascending: false });

  if (publishedOnly) {
    query = query.eq("status", "Published");
  }

  const { data: postRows } = await query;
  if (!postRows?.length) {
    return { posts: [], reacted: [] as string[] };
  }

  const postIds = postRows.map((p: { id: string }) => p.id);
  const [{ data: viewRows }, { data: reactionRows }, { data: playRows }] = await Promise.all([
    admin.from("post_views").select("post_id, event_date_enc").in("post_id", postIds),
    admin.from("reactions").select("post_id, visitor_hash, event_date_enc").in("post_id", postIds),
    admin.from("video_plays").select("post_id, event_date_enc").in("post_id", postIds),
  ]);

  const reactedSet = new Set<string>();
  const posts = await Promise.all(
    postRows.map(async (row: { id: string; status: string; pinned: boolean; payload_enc: string }) => {
      const base = await decryptAtRest<StoredPostPayload>(row.payload_enc, `posts:${row.id}`);
      const postViews = (viewRows ?? []).filter((v: { post_id: string }) => v.post_id === row.id);
      const postReactions = (reactionRows ?? []).filter(
        (r: { post_id: string; visitor_hash: string }) => {
          if (r.post_id !== row.id) return false;
          if (visitorHash && r.visitor_hash === visitorHash) {
            reactedSet.add(row.id);
          }
          return true;
        },
      );
      const postPlays = (playRows ?? []).filter((p: { post_id: string }) => p.post_id === row.id);

      const events: { date: string; type: "views" | "likes" | "plays" }[] = [];
      for (const v of postViews) {
        events.push({
          date: await decryptAtRest<string>(v.event_date_enc, `post_views:${row.id}`),
          type: "views",
        });
      }
      for (const r of postReactions) {
        events.push({
          date: await decryptAtRest<string>(r.event_date_enc, `reactions:${row.id}`),
          type: "likes",
        });
      }
      for (const p of postPlays) {
        events.push({
          date: await decryptAtRest<string>(p.event_date_enc, `video_plays:${row.id}`),
          type: "plays",
        });
      }

      return {
        ...base,
        id: row.id,
        status: row.status as StoredPostPayload["status"],
        pinned: row.pinned,
        views: postViews.length,
        likes: postReactions.length,
        plays: postPlays.length,
        events,
      };
    }),
  );

  return { posts, reacted: Array.from(reactedSet) };
}

async function hydrateComments(
  admin: SupabaseClient,
  practicumId: string,
  approvedOnly: boolean,
  allowedPostIds?: Set<string>,
) {
  let query = admin
    .from("comments")
    .select("id, post_id, status, payload_enc, created_at")
    .eq("practicum_id", practicumId)
    .order("created_at", { ascending: false });

  if (approvedOnly) {
    query = query.eq("status", "Approved");
  }

  const { data: rows } = await query;
  if (!rows?.length) {
    return [];
  }

  const filtered = allowedPostIds
    ? rows.filter((r: { post_id: string }) => allowedPostIds.has(r.post_id))
    : rows;

  return await Promise.all(
    filtered.map(async (row: { id: string; status: string; payload_enc: string }) => {
      const dec = await decryptAtRest<StoredCommentPayload>(row.payload_enc, `comments:${row.id}`);
      return {
        ...dec,
        id: row.id,
        status: row.status as StoredCommentPayload["status"],
      };
    }),
  );
}

export async function handler(req: Request): Promise<Response> {
  return await handleEncryptedJson<WorkspaceRequest, unknown>(
    req,
    "workspace",
    async (payload, ctx) => {
      const admin = createServiceClient();

      if (payload.action === "public-bundle") {
        const visitorHash = await getVisitorHash(ctx.req, payload.visitorId);
        const { data: practicum } = await admin
          .from("practicums")
          .select("id, config_enc")
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();

        if (!practicum) {
          return {
            publicProfile: {
              student: "Practicum Student",
              program: "Bachelor of Science in Computer Science",
              publicPlacement:
                "An internship journal documenting learning milestones and reflections.",
            },
            posts: [],
            comments: [],
            reacted: [],
          };
        }

        const { data: companyRow } = await admin
          .from("company_profiles")
          .select("profile_enc")
          .eq("practicum_id", practicum.id)
          .maybeSingle();

        const fullProfile = companyRow
          ? await decryptAtRest<PracticumProfilePayload>(
              companyRow.profile_enc,
              `company_profiles:${practicum.id}`,
            )
          : null;

        const { posts, reacted } = await hydratePosts(admin, practicum.id, true, visitorHash);
        const publishedIds = new Set(posts.map((p) => p.id));
        const comments = await hydrateComments(admin, practicum.id, true, publishedIds);

        return {
          publicProfile: {
            student: fullProfile?.student ?? "Practicum Student",
            program: fullProfile?.program ?? "Bachelor of Science in Computer Science",
            publicPlacement:
              fullProfile?.publicPlacement ??
              "An internship journal documenting learning milestones and reflections.",
          },
          posts,
          comments,
          reacted,
        };
      }

      if (payload.action === "dashboard-bundle") {
        const member = await authenticateRequest(ctx.req, payload.sessionToken);
        const visitorHash = await getVisitorHash(ctx.req, payload.visitorId);

        const [{ data: companyRow }, { data: dayRows }] = await Promise.all([
          admin
            .from("company_profiles")
            .select("profile_enc")
            .eq("practicum_id", member.practicumId)
            .single(),
          admin
            .from("attendance_days")
            .select("id, payload_enc, version, updated_at")
            .eq("practicum_id", member.practicumId)
            .order("updated_at", { ascending: false }),
        ]);

        const profile = companyRow
          ? await decryptAtRest<PracticumProfilePayload>(
              companyRow.profile_enc,
              `company_profiles:${member.practicumId}`,
            )
          : null;

        const days = await Promise.all(
          (dayRows ?? []).map(
            async (row: { id: string; payload_enc: string; version: number }) => {
              const decoded = await decryptAtRest<AttendanceDayPayload>(
                row.payload_enc,
                `attendance_days:${row.id}`,
              );
              return { ...decoded, id: row.id, version: row.version };
            },
          ),
        );

        days.sort((a, b) => b.date.localeCompare(a.date));

        const { posts, reacted } = await hydratePosts(
          admin,
          member.practicumId,
          member.role !== "student",
          visitorHash,
        );
        const allowedIds =
          member.role === "student" ? undefined : new Set(posts.map((p) => p.id));
        const comments = await hydrateComments(
          admin,
          member.practicumId,
          member.role !== "student",
          allowedIds,
        );

        let audit: unknown[] = [];
        let invitation: unknown = undefined;
        let adviserAccount: unknown = undefined;

        if (member.role === "student") {
          const [{ data: auditRows }, { data: inviteRow }, { data: adviserMember }] =
            await Promise.all([
              admin
                .from("audit_events")
                .select("id, payload_enc")
                .eq("practicum_id", member.practicumId)
                .order("created_at", { ascending: false })
                .limit(200),
              admin
                .from("invitations")
                .select("id, email_enc, status, created_at, expires_at")
                .eq("practicum_id", member.practicumId)
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle(),
              admin
                .from("practicum_members")
                .select("user_id")
                .eq("practicum_id", member.practicumId)
                .eq("role", "adviser")
                .eq("status", "active")
                .is("revoked_at", null)
                .maybeSingle(),
            ]);

          audit = await Promise.all(
            (auditRows ?? []).map(async (row: { payload_enc: string }) =>
              await decryptAtRest(row.payload_enc, `audit_events:${member.practicumId}`),
            ),
          );

          if (inviteRow) {
            const inviteEmail = await decryptAtRest<string>(
              inviteRow.email_enc,
              `invitations:${inviteRow.id}`,
            );
            invitation = {
              email: inviteEmail,
              token: "",
              created: inviteRow.created_at,
              expiresAt: inviteRow.expires_at,
              status: inviteRow.status,
            };
          }

          if (adviserMember?.user_id) {
            const { data: adviserProfile } = await admin
              .from("profiles")
              .select("display_name_enc, email_enc")
              .eq("user_id", adviserMember.user_id)
              .maybeSingle();

            if (adviserProfile) {
              adviserAccount = {
                name: await decryptAtRest<string>(
                  adviserProfile.display_name_enc,
                  `profiles:${adviserMember.user_id}:display_name`,
                ),
                email: await decryptAtRest<string>(
                  adviserProfile.email_enc,
                  `profiles:${adviserMember.user_id}:email`,
                ),
                passwordHash: "",
              };
            }
          }
        } else {
          adviserAccount = {
            name: member.displayName,
            email: member.email,
            passwordHash: "",
          };
        }

        return {
          role: member.role,
          profile,
          days,
          posts,
          comments,
          reacted,
          audit,
          invitation,
          adviserAccount,
          ...(member.refreshedSessionToken ? { sessionToken: member.refreshedSessionToken } : {}),
        };
      }

      throw new HttpError("Unsupported workspace action.", 400);
    },
  );
}

registerDenoServe(handler);

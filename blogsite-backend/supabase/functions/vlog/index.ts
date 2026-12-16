import { appendAuditEvent } from "../_shared/audit.ts";
import { authenticateRequest, requireOwner } from "../_shared/auth.ts";
import { decryptAtRest, encryptAtRest, hmacBlindIndex } from "../_shared/crypto.ts";
import { handleEncryptedJson, HttpError, registerDenoServe } from "../_shared/http.ts";
import { enforceRateLimit, getVisitorHash } from "../_shared/rate-limit.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import { extractYoutubeId, manilaDateKey, sanitizeText } from "../_shared/validation.ts";

type PostStatus = "Draft" | "Published" | "Archived";
type CommentStatus = "Pending" | "Approved" | "Rejected";

interface PostInput {
  id?: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  cover: string;
  category: string;
  date?: string;
  status: PostStatus;
  pinned: boolean;
  youtube: string;
}

type VlogRequest =
  | { action: "save-post"; sessionToken?: string; post: PostInput }
  | {
      action: "update-post-status";
      sessionToken?: string;
      postId: string;
      status?: PostStatus;
      pinned?: boolean;
      date?: string;
      auditAction: string;
    }
  | { action: "delete-post"; sessionToken?: string; postId: string }
  | {
      action: "moderate-comment";
      sessionToken?: string;
      commentId: string;
      status?: CommentStatus;
      delete?: boolean;
    }
  | { action: "record-view"; postId: string; visitorId?: string }
  | { action: "toggle-like"; postId: string; visitorId?: string }
  | { action: "record-play"; postId: string; visitorId?: string }
  | { action: "submit-comment"; postId: string; name: string; text: string };

function validatePostInput(post: PostInput): PostInput {
  const title = sanitizeText(post.title ?? "", 140);
  const slug = sanitizeText(post.slug ?? "", 140).toLowerCase();
  const excerpt = sanitizeText(post.excerpt ?? "", 280);
  const body = (post.body ?? "").replaceAll("\0", "").trim().slice(0, 30_000);
  const cover = (post.cover ?? "").slice(0, 720_000);
  const category = sanitizeText(post.category ?? "Journal", 45);
  const youtube = (post.youtube ?? "").trim();

  if (title.length < 3) {
    throw new HttpError("Enter a title with at least 3 characters.", 400);
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 3) {
    throw new HttpError("Use lowercase letters, digits, and hyphens.", 400);
  }
  if (excerpt.length < 10) {
    throw new HttpError("Enter an excerpt with at least 10 characters.", 400);
  }
  if (body.length < 10) {
    throw new HttpError("Add at least 10 characters of article content.", 400);
  }
  if (
    cover &&
    !/^(https?:\/\/|\/journal\/|data:image\/(?:jpeg|png|webp);base64,)/i.test(cover)
  ) {
    throw new HttpError("Use an HTTP(S) image URL or a local cover.", 400);
  }
  if (youtube && !extractYoutubeId(youtube)) {
    throw new HttpError("Enter a valid YouTube video URL.", 400);
  }
  if (!["Draft", "Published", "Archived"].includes(post.status)) {
    throw new HttpError("Invalid publication status.", 400);
  }

  return {
    id: post.id,
    slug,
    title,
    excerpt,
    body,
    cover,
    category,
    date: post.date,
    status: post.status,
    pinned: Boolean(post.pinned),
    youtube,
  };
}

export async function handler(req: Request): Promise<Response> {
  return await handleEncryptedJson<VlogRequest, unknown>(req, "vlog", async (payload, ctx) => {
    const admin = createServiceClient();

    if (
      payload.action === "record-view" ||
      payload.action === "toggle-like" ||
      payload.action === "record-play"
    ) {
      await enforceRateLimit(ctx.req, `vlog:${payload.action}`, 60, 60);
      const { data: postRow } = await admin
        .from("posts")
        .select("id, status")
        .eq("id", payload.postId)
        .maybeSingle();

      if (!postRow || postRow.status !== "Published") {
        throw new HttpError("Post not found.", 404);
      }

      const visitorHash = await getVisitorHash(ctx.req, payload.visitorId);
      const todayKey = manilaDateKey();

      if (payload.action === "record-view") {
        const eventDateEnc = await encryptAtRest(todayKey, `post_views:${postRow.id}`);
        await admin.from("post_views").insert({
          id: crypto.randomUUID(),
          post_id: postRow.id,
          visitor_hash: visitorHash,
          event_date_enc: eventDateEnc,
        });
        return { ok: true, date: todayKey };
      }

      if (payload.action === "record-play") {
        const eventDateEnc = await encryptAtRest(todayKey, `video_plays:${postRow.id}`);
        await admin.from("video_plays").insert({
          id: crypto.randomUUID(),
          post_id: postRow.id,
          visitor_hash: visitorHash,
          event_date_enc: eventDateEnc,
        });
        return { ok: true, date: todayKey };
      }

      const { data: existingReaction } = await admin
        .from("reactions")
        .select("id")
        .eq("post_id", postRow.id)
        .eq("visitor_hash", visitorHash)
        .maybeSingle();

      if (existingReaction) {
        await admin.from("reactions").delete().eq("id", existingReaction.id);
        return { liked: false, date: todayKey };
      }

      const eventDateEnc = await encryptAtRest(todayKey, `reactions:${postRow.id}`);
      await admin.from("reactions").insert({
        id: crypto.randomUUID(),
        post_id: postRow.id,
        visitor_hash: visitorHash,
        event_date_enc: eventDateEnc,
      });
      return { liked: true, date: todayKey };
    }

    if (payload.action === "submit-comment") {
      await enforceRateLimit(ctx.req, "vlog:submit-comment", 60, 5);
      const name = sanitizeText(payload.name ?? "", 60);
      const text = sanitizeText(payload.text ?? "", 1000);
      if (name.length < 2 || text.length < 5) {
        throw new HttpError(
          "Enter at least 2 characters for your name and 5 for your comment.",
          400,
        );
      }

      const { data: postRow } = await admin
        .from("posts")
        .select("id, practicum_id, status")
        .eq("id", payload.postId)
        .maybeSingle();

      if (!postRow || postRow.status !== "Published") {
        throw new HttpError("Post not found.", 404);
      }

      const commentId = crypto.randomUUID();
      const date = manilaDateKey();
      const commentObj = {
        id: commentId,
        postId: postRow.id,
        name,
        text,
        date,
        status: "Pending" as const,
      };
      const payloadEnc = await encryptAtRest(commentObj, `comments:${commentId}`);

      const { error } = await admin.from("comments").insert({
        id: commentId,
        practicum_id: postRow.practicum_id,
        post_id: postRow.id,
        status: "Pending",
        payload_enc: payloadEnc,
      });

      if (error) {
        throw new HttpError("Unable to submit comment.", 500);
      }

      return { comment: commentObj };
    }

    // All CMS management actions below require student/owner role
    const member = await authenticateRequest(ctx.req, payload.sessionToken);
    requireOwner(member);

    if (payload.action === "save-post") {
      const clean = validatePostInput(payload.post);
      const slugHash = await hmacBlindIndex(`post_slug:${member.practicumId}:${clean.slug}`);

      const { data: slugConflict } = await admin
        .from("posts")
        .select("id")
        .eq("practicum_id", member.practicumId)
        .eq("slug_hash", slugHash)
        .maybeSingle();

      if (slugConflict && slugConflict.id !== clean.id) {
        throw new HttpError("This slug is already used by another post.", 409);
      }

      const isEdit = Boolean(clean.id);
      const postId = clean.id || crypto.randomUUID();
      let beforeSummary: Record<string, unknown> | undefined;

      if (isEdit) {
        const { data: oldRow } = await admin
          .from("posts")
          .select("id, status, payload_enc")
          .eq("id", postId)
          .eq("practicum_id", member.practicumId)
          .maybeSingle();

        if (!oldRow) {
          throw new HttpError("Post not found.", 404);
        }
        const oldData = await decryptAtRest<PostInput>(oldRow.payload_enc, `posts:${postId}`);
        beforeSummary = { title: oldData.title, status: oldRow.status, slug: oldData.slug };
      }

      const storedDate = clean.date || (clean.status === "Published" ? manilaDateKey() : "");
      const postPayload = {
        ...clean,
        id: postId,
        date: storedDate,
      };
      const payloadEnc = await encryptAtRest(postPayload, `posts:${postId}`);

      const { error } = await admin.from("posts").upsert(
        {
          id: postId,
          practicum_id: member.practicumId,
          slug_hash: slugHash,
          status: clean.status,
          pinned: clean.pinned,
          payload_enc: payloadEnc,
        },
        { onConflict: "id" },
      );

      if (error) {
        throw new HttpError("Post could not be saved.", 500);
      }

      const auditEvent = await appendAuditEvent({
        practicumId: member.practicumId,
        actorId: member.userId,
        actorName: member.displayName,
        action: isEdit ? "Updated" : "Created",
        entity: "Vlog post",
        record: clean.title,
        summary: `Saved "${clean.title}" as ${clean.status.toLowerCase()}.`,
        before: beforeSummary,
        after: { title: clean.title, status: clean.status, slug: clean.slug },
      });

      return { post: postPayload, auditEvent };
    }

    if (payload.action === "update-post-status") {
      const { data: row } = await admin
        .from("posts")
        .select("id, status, pinned, payload_enc")
        .eq("id", payload.postId)
        .eq("practicum_id", member.practicumId)
        .maybeSingle();

      if (!row) {
        throw new HttpError("Post not found.", 404);
      }

      const existing = await decryptAtRest<PostInput>(row.payload_enc, `posts:${row.id}`);
      const nextStatus = payload.status ?? (row.status as PostStatus);
      const nextPinned = payload.pinned ?? row.pinned;
      const nextDate =
        existing.date || payload.date || (nextStatus === "Published" ? manilaDateKey() : "");

      const nextPost = {
        ...existing,
        id: row.id,
        status: nextStatus,
        pinned: nextPinned,
        date: nextDate,
      };
      const payloadEnc = await encryptAtRest(nextPost, `posts:${row.id}`);

      const { error } = await admin
        .from("posts")
        .update({ status: nextStatus, pinned: nextPinned, payload_enc: payloadEnc })
        .eq("id", row.id)
        .eq("practicum_id", member.practicumId);

      if (error) {
        throw new HttpError("Failed to update post.", 500);
      }

      const auditEvent = await appendAuditEvent({
        practicumId: member.practicumId,
        actorId: member.userId,
        actorName: member.displayName,
        action: payload.auditAction,
        entity: "Vlog post",
        record: existing.title,
        summary: `${payload.auditAction} "${existing.title}".`,
        before: { status: row.status, pinned: row.pinned },
        after: { status: nextStatus, pinned: nextPinned },
      });

      return { post: nextPost, auditEvent };
    }

    if (payload.action === "delete-post") {
      const { data: row } = await admin
        .from("posts")
        .select("id, status, payload_enc")
        .eq("id", payload.postId)
        .eq("practicum_id", member.practicumId)
        .maybeSingle();

      if (!row) {
        throw new HttpError("Post not found.", 404);
      }

      const existing = await decryptAtRest<PostInput>(row.payload_enc, `posts:${row.id}`);
      const { error } = await admin
        .from("posts")
        .delete()
        .eq("id", row.id)
        .eq("practicum_id", member.practicumId);

      if (error) {
        throw new HttpError("Failed to delete post.", 500);
      }

      const auditEvent = await appendAuditEvent({
        practicumId: member.practicumId,
        actorId: member.userId,
        actorName: member.displayName,
        action: "Deleted",
        entity: "Vlog post",
        record: existing.title,
        summary: "Deleted post and associated comments.",
        before: { title: existing.title, slug: existing.slug, status: row.status },
      });

      return { deletedId: row.id, auditEvent };
    }

    if (payload.action === "moderate-comment") {
      const { data: row } = await admin
        .from("comments")
        .select("id, status, payload_enc")
        .eq("id", payload.commentId)
        .eq("practicum_id", member.practicumId)
        .maybeSingle();

      if (!row) {
        throw new HttpError("Comment not found.", 404);
      }

      const existing = await decryptAtRest<{
        id: string;
        postId: string;
        name: string;
        text: string;
        date: string;
        status: CommentStatus;
      }>(row.payload_enc, `comments:${row.id}`);

      if (payload.delete) {
        await admin
          .from("comments")
          .delete()
          .eq("id", row.id)
          .eq("practicum_id", member.practicumId);

        const auditEvent = await appendAuditEvent({
          practicumId: member.practicumId,
          actorId: member.userId,
          actorName: member.displayName,
          action: "Deleted",
          entity: "Vlog comment",
          record: row.id,
          summary: `Deleted comment from ${existing.name}.`,
          before: row.status,
        });

        return { deletedId: row.id, auditEvent };
      }

      if (!payload.status || !["Approved", "Rejected", "Pending"].includes(payload.status)) {
        throw new HttpError("Invalid comment status.", 400);
      }

      const nextComment = { ...existing, status: payload.status };
      const payloadEnc = await encryptAtRest(nextComment, `comments:${row.id}`);

      await admin
        .from("comments")
        .update({
          status: payload.status,
          payload_enc: payloadEnc,
          moderated_at: new Date().toISOString(),
        })
        .eq("id", row.id)
        .eq("practicum_id", member.practicumId);

      const auditEvent = await appendAuditEvent({
        practicumId: member.practicumId,
        actorId: member.userId,
        actorName: member.displayName,
        action: payload.status,
        entity: "Vlog comment",
        record: row.id,
        summary: `${payload.status} comment from ${existing.name}.`,
        before: row.status,
        after: payload.status,
      });

      return { comment: nextComment, auditEvent };
    }

    throw new HttpError("Unsupported vlog action.", 400);
  });
}

registerDenoServe(handler);

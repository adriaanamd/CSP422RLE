import { useState, type ChangeEvent } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  Badge,
  Button,
  Field,
  Heading,
  Modal,
  Notice,
  Photo,
  btn,
  field,
  panel,
} from "../../components/ui";
import { pretty, today } from "../../lib/dates";
import { Link, useNavigate, useParams } from "../../lib/navigation";
import { backendApi } from "../../services/api";
import { useStore } from "../../services/store";
import type { Comment, Post } from "../../types/domain";
import { ArticleContent, Missing, videoId } from "../vlog/Public";

const states = ["Draft", "Published", "Archived"] as const;

const defaultPost: Post = {
  id: "",
  slug: "",
  title: "",
  excerpt: "",
  body: "",
  cover: "",
  category: "Journal",
  date: "",
  status: "Draft",
  pinned: false,
  youtube: "",
  views: 0,
  likes: 0,
  plays: 0,
  events: [],
};

export function Cms() {
  const { state, mutateState } = useStore();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState<Post>();
  const [busy, setBusy] = useState(false);
  const normalizedSearch = search.toLowerCase();
  const list = state.posts.filter(
    (p) =>
      (!status || p.status === status) &&
      `${p.title} ${p.slug} ${p.category}`.toLowerCase().includes(normalizedSearch),
  );

  async function change(p: Post, next: Post, action: string): Promise<void> {
    if (busy) return;
    setBusy(true);
    try {
      const res = await backendApi.vlog.updatePostStatus({
        postId: p.id,
        status: next.status,
        pinned: next.pinned,
        date: next.date,
        auditAction: action,
      });
      mutateState((current) => ({
        ...current,
        posts: current.posts.map((currentPost) =>
          currentPost.id === p.id ? { ...currentPost, ...res.post } : currentPost,
        ),
        audit: [res.auditEvent, ...current.audit],
      }));
      setMessage(`Post ${action.toLowerCase()}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update post.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Heading
        title="Vlog CMS"
        description="Manage public journal entries separately from the private ledger."
        actions={
          <Link
            className={btn({ variant: "primary", className: "w-full sm:w-auto" })}
            to="/dashboard/vlog/new"
          >
            New post
          </Link>
        }
      />
      <Summary posts={state.posts} comments={state.comments} />
      <div className="my-4 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Engagement posts={state.posts} compact />
        <section className={`${panel} p-4`}>
          <h2 className="mb-3 text-lg font-bold">Recent publishing activity</h2>
          {state.audit.filter((a) => a.entity.startsWith("Vlog")).length ? (
            state.audit
              .filter((a) => a.entity.startsWith("Vlog"))
              .slice(0, 4)
              .map((a) => (
                <div className="border-t border-line py-3" key={a.id}>
                  <p>{a.summary}</p>
                  <p className="text-muted">{pretty(a.date)}</p>
                </div>
              ))
          ) : (
            <Notice>No recent publishing activity. Edit or publish a post to get started.</Notice>
          )}
        </section>
      </div>
      <div className={`${panel} mb-4 grid gap-3 p-4 sm:grid-cols-2`}>
        <Field label="Search posts">
          <input className={field} value={search} onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <Field label="Publication status">
          <select className={field} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </Field>
      </div>
      {message && (
        <div className="mb-4">
          <Notice>{message}</Notice>
        </div>
      )}
      {!list.length ? (
        <Notice>No entries match your filters.</Notice>
      ) : (
        <div className={`${panel} divide-y divide-line`}>
          {list.map((p) => (
            <article className="flex flex-wrap items-center justify-between gap-3 p-4" key={p.id}>
              <div className="min-w-0">
                <h2 className="font-bold break-words">{p.title}</h2>
                <p className="mt-1 text-muted">
                  <span className="break-all">/{p.slug}</span>{" "}
                  <span className="whitespace-nowrap">· {p.views} views</span>
                </p>
                <div className="mt-2 flex gap-2">
                  <Badge>{p.status}</Badge>
                  {p.pinned && <Badge>Pinned</Badge>}
                </div>
              </div>
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
                <Link to={`/dashboard/vlog/${p.id}/edit`} className={btn()}>
                  Edit
                </Link>
                <Link to={`/dashboard/vlog/${p.id}/analytics`} className={btn()}>
                  Analytics
                </Link>
                <Button
                  onClick={() =>
                    change(
                      p,
                      {
                        ...p,
                        status: p.status === "Published" ? "Draft" : "Published",
                        date: p.date || today(),
                      },
                      p.status === "Published" ? "Unpublished" : "Published",
                    )
                  }
                >
                  {p.status === "Published" ? "Unpublish" : "Publish"}
                </Button>
                <Button
                  onClick={() =>
                    change(p, { ...p, pinned: !p.pinned }, p.pinned ? "Unpinned" : "Pinned")
                  }
                >
                  {p.pinned ? "Unpin" : "Pin"}
                </Button>
                {p.status !== "Archived" && (
                  <Button onClick={() => change(p, { ...p, status: "Archived" }, "Archived")}>
                    Archive
                  </Button>
                )}
                <Button className="text-accent" onClick={() => setDeleting(p)}>
                  Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
      {deleting && (
        <Modal title="Delete post?" open onOpenChange={(v) => !v && setDeleting(undefined)}>
          <p>This permanently deletes “{deleting.title}” and its comments from this browser.</p>
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => {
                void (async () => {
                  setBusy(true);
                  try {
                    const res = await backendApi.vlog.deletePost(deleting.id);
                    mutateState((s) => ({
                      ...s,
                      posts: s.posts.filter((p) => p.id !== res.deletedId),
                      comments: s.comments.filter((c) => c.postId !== res.deletedId),
                      reacted: s.reacted.filter((id) => id !== res.deletedId),
                      audit: [res.auditEvent, ...s.audit],
                    }));
                    setDeleting(undefined);
                    setMessage("Post deleted.");
                  } catch (error) {
                    setMessage(error instanceof Error ? error.message : "Unable to delete post.");
                  } finally {
                    setBusy(false);
                  }
                })();
              }}
            >
              Delete post
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
const schema = z.object({
  title: z.string().trim().min(3, "Enter a title with at least 3 characters.").max(140),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(140)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, digits, and hyphens."),
  excerpt: z.string().trim().min(10, "Enter an excerpt with at least 10 characters.").max(280),
  body: z.string().trim().min(10, "Add at least 10 characters of article content.").max(30000),
  cover: z
    .string()
    .max(720000)
    .refine(
      (s) => !s || /^(https?:\/\/|\/journal\/|data:image\/(?:jpeg|png|webp);base64,)/i.test(s),
      "Use an HTTP(S) image URL or a local cover.",
    ),
  category: z.string().trim().max(45),
  youtube: z.string().refine((s) => !s || !!videoId(s), "Enter a valid YouTube video URL."),
  status: z.enum(states),
  pinned: z.boolean(),
});

type Editable = z.infer<typeof schema>;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function Editor() {
  const { id } = useParams();
  const { state } = useStore();
  const saved = id ? state.posts.find((p) => p.id === id) : defaultPost;
  return saved ? <EditorForm key={id ?? "new"} saved={saved} /> : <Missing />;
}
function EditorForm({ saved }: { saved: Post }) {
  const { state, mutateState } = useStore();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(false);
  const [editedSlug, setEditedSlug] = useState(!!saved.id);
  const [message, setMessage] = useState("");
  const [loadingCover, setLoadingCover] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Editable>({ resolver: zodResolver(schema), defaultValues: saved });
  // oxlint-disable-next-line react/incompatible-library -- React Hook Form owns this subscription API.
  const v = watch();
  const renderPost = { ...saved, ...v };
  async function save(value: Editable, draft = false): Promise<void> {
    if (state.posts.some((p) => p.slug === value.slug && p.id !== saved.id)) {
      setError("slug", { message: "This slug is already used by another post." });
      return;
    }
    try {
      const res = await backendApi.vlog.savePost({
        id: saved.id || undefined,
        slug: value.slug,
        title: value.title,
        excerpt: value.excerpt,
        body: value.body,
        cover: value.cover,
        category: value.category,
        date: saved.date || (value.status === "Published" && !draft ? today() : ""),
        status: draft ? "Draft" : value.status,
        pinned: value.pinned,
        youtube: value.youtube,
      });
      const savedPost: Post = {
        ...saved,
        ...res.post,
        views: saved.views ?? 0,
        likes: saved.likes ?? 0,
        plays: saved.plays ?? 0,
        events: saved.events ?? [],
      };
      mutateState((s) => ({
        ...s,
        posts: saved.id
          ? s.posts.map((p) => (p.id === savedPost.id ? savedPost : p))
          : [savedPost, ...s.posts],
        audit: [res.auditEvent, ...s.audit],
      }));
      navigate("/dashboard/vlog");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Post could not be saved.");
    }
  }

  function handleCoverChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (file.size > 525000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Choose a JPEG, PNG, or WebP cover up to 525 KB.");
      return;
    }

    setLoadingCover(true);
    const reader = new FileReader();

    reader.onload = () => {
      setValue("cover", String(reader.result));
      setLoadingCover(false);
      setMessage("Public cover selected.");
    };

    reader.onerror = () => {
      setLoadingCover(false);
      setMessage("Cover could not be read.");
    };

    reader.readAsDataURL(file);
  }

  return (
    <>
      <Link
        to="/dashboard/vlog"
        className={`${btn({ variant: "ghost", className: "-ml-2 px-2 sm:ml-0 sm:px-4" })} mb-3`}
      >
        ← Back to posts
      </Link>
      <Heading
        title={saved.id ? "Edit post" : "New vlog post"}
        description="Compose in Markdown. New entries start as drafts."
        actions={
          <Button className="w-full sm:w-auto" onClick={() => setPreview(true)}>
            Preview post
          </Button>
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <form
          className={`${panel} grid gap-4 p-4 sm:p-5`}
          noValidate
          onSubmit={handleSubmit((value) => save(value))}
        >
          <Field label="Title" error={errors.title?.message}>
            <input
              className={field}
              {...register("title", {
                onChange: (e) => {
                  if (!editedSlug) setValue("slug", slugify(e.target.value));
                },
              })}
            />
          </Field>
          <Field label="Slug" error={errors.slug?.message}>
            <input
              className={field}
              {...register("slug", { onChange: () => setEditedSlug(true) })}
            />
          </Field>
          <Field label="Excerpt" error={errors.excerpt?.message}>
            <textarea className={field} rows={2} {...register("excerpt")} />
          </Field>
          <Field label="Cover image URL" error={errors.cover?.message}>
            <input className={field} {...register("cover")} />
          </Field>
          <Field label="Or choose a public cover (up to 525 KB)">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className={field}
              onChange={handleCoverChange}
            />
          </Field>
          <Field label="Category or week label" error={errors.category?.message}>
            <input className={field} {...register("category")} />
          </Field>
          <Field label="Markdown content" error={errors.body?.message}>
            <textarea
              className={field}
              rows={8}
              placeholder="## A lesson learned"
              {...register("body")}
            />
          </Field>
          <p className="text-muted">
            Embed a public image with <code>![description](https://…)</code>. Never use private
            attendance evidence in a post.
          </p>
          <Field label="YouTube URL" error={errors.youtube?.message}>
            <input className={field} {...register("youtube")} />
          </Field>
          <Field label="Publication status" error={errors.status?.message}>
            <select className={field} defaultValue={saved.status} {...register("status")}>
              {states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" {...register("pinned")} /> Pin post in the public vlog
          </label>
          {message && <Notice>{message}</Notice>}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button type="submit" variant="primary" disabled={loadingCover || isSubmitting}>
              Save post
            </Button>
            <Button
              disabled={loadingCover || isSubmitting}
              onClick={handleSubmit((v) => save(v, true))}
            >
              Save draft
            </Button>
          </div>
        </form>
        <div className={`${panel} hidden min-w-0 p-5 xl:block`}>
          <p className="mb-3 font-semibold text-accent">Live preview · not published</p>
          <PostPreview post={renderPost} />
        </div>
      </div>
      {preview && (
        <Modal title="Post preview" open onOpenChange={setPreview}>
          <PostPreview post={renderPost} />
        </Modal>
      )}
    </>
  );
}
function PostPreview({ post }: { post: Post }) {
  return (
    <>
      <h2 className="text-2xl font-extrabold break-words">{post.title || "Untitled post"}</h2>
      {post.cover && (
        <Photo
          className="mt-3 aspect-[2] w-full rounded-lg object-cover"
          src={post.cover}
          alt="Post cover preview"
        />
      )}
      <p className="my-3 text-muted">{post.excerpt || "The excerpt will appear here."}</p>
      <ArticleContent key={post.youtube} post={post} />
    </>
  );
}
function Summary({ posts, comments }: { posts: Post[]; comments: Comment[] }) {
  const metrics = [
    { label: "Total posts", value: posts.length },
    { label: "Published posts", value: posts.filter((p) => p.status === "Published").length },
    { label: "Draft posts", value: posts.filter((p) => p.status === "Draft").length },
    { label: "Total views", value: posts.reduce((n, p) => n + p.views, 0) },
    { label: "Total reactions", value: posts.reduce((n, p) => n + p.likes, 0) },
    { label: "Total comments", value: comments.length },
    { label: "Video plays", value: posts.reduce((n, p) => n + p.plays, 0) },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {metrics.map((metric, index) => (
        <div
          className={`${panel} p-3 sm:p-4 ${index === metrics.length - 1 ? "col-span-2 sm:col-span-1" : ""}`}
          key={metric.label}
        >
          <p className="text-xs text-muted sm:text-sm">{metric.label}</p>
          <p className="mt-1 text-xl font-extrabold sm:text-2xl">{metric.value}</p>
        </div>
      ))}
    </div>
  );
}
function Engagement({ posts, compact = false }: { posts: Post[]; compact?: boolean }) {
  const dates = new Map<
    string,
    { date: string; Views: number; Reactions: number; Video: number }
  >();
  posts
    .flatMap((p) => p.events)
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((e) => {
      const record = dates.get(e.date) || {
        date: pretty(e.date).split(",")[0],
        Views: 0,
        Reactions: 0,
        Video: 0,
      };
      const key = e.type === "views" ? "Views" : e.type === "likes" ? "Reactions" : "Video";

      record[key] += 1;
      dates.set(e.date, record);
    });
  return (
    <section className={`${panel} min-w-0 p-4`}>
      <h2 className="text-lg font-bold">Engagement over time</h2>
      <p className="mb-3 text-muted">
        Recorded daily interactions; headline totals include seeded activity.
      </p>
      {dates.size ? (
        <>
          <div className={compact ? "h-48" : "h-64"}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[...dates.values()].slice(-20)}
                margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
              >
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                  minTickGap={16}
                />
                <YAxis
                  width={34}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{ background: "var(--surface)", borderColor: "var(--line)" }}
                />
                <Bar dataKey="Views" fill="#24815a" isAnimationActive={false} />
                <Bar dataKey="Reactions" fill="#a63e1b" isAnimationActive={false} />
                <Bar dataKey="Video" fill="#5867ae" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-4">
            {[
              ["Views", "#24815a"],
              ["Reactions", "#a63e1b"],
              ["Video plays", "#5867ae"],
            ].map(([label, color]) => (
              <span className="flex items-center gap-2" key={label}>
                <i className="size-2.5 rounded" style={{ background: color }} />
                {label}
              </span>
            ))}
          </div>
        </>
      ) : (
        <Notice>No tracked engagement yet.</Notice>
      )}
    </section>
  );
}
export function Analytics() {
  const { id } = useParams();
  const { state } = useStore();
  const post = state.posts.find((p) => p.id === id);

  if (id && !post) {
    return <Missing />;
  }

  const posts = post ? [post] : state.posts;
  const comments = post ? state.comments.filter((c) => c.postId === post.id) : state.comments;
  return (
    <>
      {post && (
        <Link className={`${btn({ variant: "ghost" })} mb-3`} to="/dashboard/vlog">
          ← Back to posts
        </Link>
      )}
      <Heading
        title={post ? `${post.title} · Analytics` : "Vlog analytics"}
        description="Browser-local views, reactions, comments, and video plays."
      />
      <Summary posts={posts} comments={comments} />
      <div className="mt-4">
        <Engagement posts={posts} />
      </div>
      <div className={`${panel} mt-4 p-4`}>
        <h2 className="mb-2 text-lg font-bold">Comment engagement</h2>
        <p>
          {comments.filter((c) => c.status === "Approved").length} approved ·{" "}
          {comments.filter((c) => c.status === "Pending").length} pending ·{" "}
          {comments.filter((c) => c.status === "Rejected").length} rejected
        </p>
      </div>
    </>
  );
}
export function Comments() {
  const { state, mutateState } = useStore();
  const [filter, setFilter] = useState("Pending");
  const [remove, setRemove] = useState<Comment>();
  const [busy, setBusy] = useState(false);
  const list = state.comments.filter((c) => !filter || c.status === filter);

  async function change(comment: Comment, nextStatus?: Comment["status"]): Promise<void> {
    if (busy) return;
    setBusy(true);
    try {
      const res = await backendApi.vlog.moderateComment({
        commentId: comment.id,
        status: nextStatus,
        delete: !nextStatus,
      });
      mutateState((current) => ({
        ...current,
        comments: nextStatus
          ? current.comments.map((currentComment) =>
              currentComment.id === comment.id
                ? { ...currentComment, status: nextStatus }
                : currentComment,
            )
          : current.comments.filter((currentComment) => currentComment.id !== comment.id),
        audit: [res.auditEvent, ...current.audit],
      }));
      setRemove(undefined);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading
        title="Comment moderation"
        description="Only approved comments appear in the public vlog."
      />
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        {["Pending", "Approved", "Rejected", ""].map((f) => (
          <Button
            key={f}
            className="shrink-0 whitespace-nowrap"
            aria-pressed={f === filter}
            onClick={() => setFilter(f)}
          >
            {f || "All comments"} · {state.comments.filter((c) => !f || c.status === f).length}
          </Button>
        ))}
      </div>
      {!list.length ? (
        <Notice>No comments in this view.</Notice>
      ) : (
        <div className="grid gap-3">
          {list.map((c) => (
            <article key={c.id} className={`${panel} p-4`}>
              <div className="flex flex-wrap items-center gap-2">
                <b>{c.name}</b>
                <Badge>{c.status}</Badge>
              </div>
              <p className="my-2 text-muted">
                {state.posts.find((p) => p.id === c.postId)?.title || "Unknown post"} ·{" "}
                {pretty(c.date)}
              </p>
              <p className="mb-3 break-words">{c.text}</p>
              <div className="flex flex-wrap gap-2">
                {c.status !== "Approved" && (
                  <Button onClick={() => change(c, "Approved")}>Approve</Button>
                )}
                {c.status !== "Rejected" && (
                  <Button onClick={() => change(c, "Rejected")}>Reject</Button>
                )}
                <Button onClick={() => setRemove(c)}>Delete</Button>
              </div>
            </article>
          ))}
        </div>
      )}
      {remove && (
        <Modal open title="Delete comment?" onOpenChange={(v) => !v && setRemove(undefined)}>
          <p>This removes the comment permanently from this browser.</p>
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button onClick={() => setRemove(undefined)}>Cancel</Button>
            <Button variant="primary" onClick={() => change(remove)}>
              Delete comment
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

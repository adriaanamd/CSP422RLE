import { useCallback, useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Eye,
  GraduationCap,
  Heart,
  LogIn,
  MapPin,
  Search,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import {
  Badge,
  Brand,
  Button,
  Field,
  Notice,
  Photo,
  Theme,
  btn,
  field,
  panel,
} from "../../components/ui";
import { pretty } from "../../lib/dates";
import { Link, NavLink, Outlet, useParams } from "../../lib/navigation";
import { backendApi } from "../../services/api";
import { useStore } from "../../services/store";
import type { Post } from "../../types/domain";

export function published(posts: Post[]): Post[] {
  return posts
    .filter((post) => post.status === "Published")
    .sort((a, b) => b.date.localeCompare(a.date));
}

const shell = "mx-auto w-full max-w-[1280px] px-4 sm:px-9 lg:px-14";

export function PublicLayout() {
  const { role } = useStore();
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div
          className={`${shell} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 sm:flex sm:min-h-[74px] sm:justify-between sm:gap-4 sm:py-2`}
        >
          <div className="min-w-0 py-2 sm:py-0">
            <Brand responsive />
          </div>
          <nav
            aria-label="Public navigation"
            className="col-span-2 -mx-4 grid grid-cols-3 border-t border-line sm:mx-0 sm:flex sm:items-center sm:gap-7 sm:border-t-0"
          >
            {[
              ["/", "Home"],
              ["/vlog", "Vlog"],
              ["/about", "About"],
            ].map(([url, name]) => (
              <NavLink
                key={url}
                to={url}
                end={url === "/"}
                className={({ isActive }) =>
                  `inline-flex min-h-11 items-center justify-center border-b-2 px-2 text-sm font-semibold whitespace-nowrap sm:px-1 ${isActive ? "border-accent bg-tint/50 text-accent sm:bg-transparent" : "border-transparent text-muted hover:text-ink"}`
                }
              >
                {name}
              </NavLink>
            ))}
          </nav>
          <div className="col-start-2 row-start-1 flex shrink-0 items-center gap-1.5 py-2 sm:gap-3 sm:py-0">
            <Theme />
            <Link
              className={btn({
                variant: "solid",
                className: "gap-1.5 px-3 whitespace-nowrap sm:gap-2 sm:px-4",
              })}
              to={role ? "/dashboard" : "/login"}
            >
              <LogIn size={16} className="hidden min-[360px]:block" />
              {role ? "Dashboard" : "Sign in"}
            </Link>
          </div>
        </div>
      </header>
      <Outlet />
      <footer className="mt-12 border-t border-line bg-surface sm:mt-14">
        <div
          className={`${shell} flex flex-col items-start gap-2 py-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-5 sm:gap-y-2 sm:py-5`}
        >
          <Brand />
          <p className="text-muted">A Practicum II journal · Academic Year 2026–2027</p>
          <Link
            to="/about"
            className="inline-flex min-h-11 items-center gap-2 text-muted hover:text-ink"
          >
            About this project <ArrowUpRight size={15} />
          </Link>
        </div>
      </footer>
    </>
  );
}

export function Home() {
  const { state } = useStore();
  return (
    <main className={shell}>
      <section className="grid items-center gap-7 border-b border-line pt-7 pb-8 sm:gap-8 sm:pt-13 sm:pb-12 lg:grid-cols-[1fr_0.94fr] lg:gap-14">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#e8cdbb] bg-tint px-3 py-1.5 text-xs font-bold tracking-[.12em] text-accent uppercase">
            <span className="size-1.5 rounded-full bg-accent" /> Practicum II{" "}
            <span aria-hidden>·</span> AY 2026–2027
          </div>
          <h1 className="mt-4 text-[clamp(2.5rem,11vw,5.55rem)] leading-[.99] font-[850] tracking-[-.075em] sm:mt-5">
            Learning by
            <br />
            <span className="text-accent">doing.</span>
          </h1>
          <p className="mt-4 text-lg font-bold tracking-tight sm:mt-5 sm:text-xl">
            Hi, I’m {state.profile.student}
          </p>
          <p className="mt-2 flex items-center gap-2 text-muted">
            <GraduationCap size={19} className="shrink-0 text-accent" />
            {state.profile.program}
          </p>
          <p className="mt-4 max-w-[44ch] text-base leading-[1.7] text-muted sm:mt-5 sm:leading-[1.75]">
            {state.profile.publicPlacement}
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
            <Link to="/vlog" className={`${btn({ variant: "primary" })} w-full sm:w-auto`}>
              <BookOpen size={17} /> Explore the vlog <ArrowRight size={17} />
            </Link>
            <Link to="/about" className={`${btn()} w-full sm:w-auto`}>
              About this journey <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
        <figure className="relative overflow-hidden rounded-[18px] bg-[#283329]">
          <Photo
            src="/journal/hero.webp"
            alt="A warmly lit developer workspace with two monitors at dusk"
            className="aspect-[1.38] w-full object-cover"
          />
          <figcaption className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-[#1c231e]/95 px-4 py-3 text-white sm:px-6 sm:py-3.5">
            <div>
              <p className="text-xs font-bold tracking-[.15em] text-[#ffc49d] uppercase">
                The practicum journal
              </p>
              <p className="mt-1 text-sm font-medium">Small steps. Real experience.</p>
            </div>
            <ArrowDownRight size={22} className="shrink-0 text-[#ffc49d]" />
          </figcaption>
        </figure>
      </section>
      <section className="pt-8 sm:pt-10" aria-labelledby="latest">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-bold tracking-[.15em] text-accent uppercase">
              <span className="h-px w-5 bg-accent" /> From the journal
            </p>
            <h2 id="latest" className="text-3xl font-extrabold tracking-[-.045em] sm:text-[2.5rem]">
              Latest vlog entries
            </h2>
            <p className="mt-1.5 text-muted">
              Weekly notes on the work, the lessons, and everything in between.
            </p>
          </div>
          <Link to="/vlog" className={`${btn()} w-full sm:w-auto`}>
            View all posts <ArrowRight size={16} />
          </Link>
        </div>
        <PostGrid posts={published(state.posts).slice(0, 3)} />
      </section>
    </main>
  );
}

export function About() {
  const { state } = useStore();
  return (
    <main className={`${shell} py-8 sm:py-12`}>
      <div className="grid items-center gap-7 sm:gap-8 lg:grid-cols-2">
        <div>
          <Badge>Practicum II · AY 2026–2027</Badge>
          <h1 className="my-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
            About the journey
          </h1>
          <p className="text-lg font-bold sm:text-xl">{state.profile.student}</p>
          <p className="mt-2 flex items-center gap-2 text-muted">
            <GraduationCap size={18} className="shrink-0" /> {state.profile.program}
          </p>
          <p className="mt-5 max-w-prose text-base leading-7 text-muted sm:mt-6">
            {state.profile.publicPlacement}
          </p>
          <p className="mt-4 max-w-prose text-base leading-7 text-muted">
            This public journal shares demonstration reflections, not attendance or workplace
            evidence. The private practicum workspace is separate.
          </p>
          <Link to="/vlog" className={`${btn({ variant: "primary" })} mt-6 w-full sm:w-auto`}>
            Read the journal <ArrowRight size={16} />
          </Link>
        </div>
        <Photo
          src="/journal/reflection.webp"
          alt="Notebook and laptop in a sunlit workspace"
          className="aspect-[1.55] w-full rounded-2xl object-cover"
        />
      </div>
    </main>
  );
}

export function PostGrid({ posts }: { posts: Post[] }) {
  if (!posts.length) {
    return <Notice>No published entries match your search.</Notice>;
  }

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <article key={p.id} className={`${panel} group min-w-0 overflow-hidden`}>
          <Link to={`/vlog/${p.slug}`} className="block">
            <div className="relative overflow-hidden">
              <Photo
                src={p.cover}
                alt=""
                className="aspect-[2.12] w-full object-cover transition-transform group-hover:scale-[1.025]"
              />
              <span className="absolute top-3 left-3 rounded-md bg-surface px-2.5 py-1.5 text-xs font-bold text-ink">
                {p.category || "Journal"}
              </span>
              {p.pinned && (
                <span className="absolute top-3 right-3 rounded-md bg-[#a63e1b] px-2.5 py-1.5 text-xs font-bold text-white">
                  Pinned
                </span>
              )}
            </div>
            <div className="p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-muted">
                <CalendarDays size={15} /> {pretty(p.date)} <span aria-hidden>·</span> Demo entry
              </p>
              <h3 className="mt-2 text-lg font-extrabold tracking-tight">{p.title}</h3>
              <p className="mt-2 leading-6 text-muted">{p.excerpt}</p>
              <span className="mt-4 inline-flex items-center gap-2 font-bold text-accent">
                Read entry <ArrowUpRight size={15} />
              </span>
            </div>
          </Link>
        </article>
      ))}
    </div>
  );
}

export function Vlog() {
  const { state } = useStore();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const normalizedQuery = query.toLowerCase();
  const list = published(state.posts)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned))
    .filter((p) => `${p.title} ${p.excerpt} ${p.category}`.toLowerCase().includes(normalizedQuery));
  const pages = Math.max(1, Math.ceil(list.length / 6));
  const now = Math.min(pages, page);
  return (
    <main className={`${shell} py-8 sm:py-11`}>
      <Badge>The practicum journal</Badge>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl">Internship vlog</h1>
      <p className="mt-2.5 text-base text-muted sm:mt-3">
        Demonstration stories, lessons, and reflections from the internship journey.
      </p>
      <label className="relative my-5 block max-w-md sm:my-7">
        <Search
          size={18}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
        />
        <input
          aria-label="Search posts"
          placeholder="Search posts…"
          className={`${field} pl-10`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <PostGrid posts={list.slice((now - 1) * 6, now * 6)} />
      {pages > 1 && (
        <div className="mt-6 flex items-center justify-between gap-2 sm:justify-start sm:gap-4">
          <Button disabled={now === 1} onClick={() => setPage(now - 1)}>
            Previous
          </Button>
          <span className="text-center text-sm text-muted">
            Page {now} of {pages}
          </span>
          <Button disabled={now === pages} onClick={() => setPage(now + 1)}>
            Next
          </Button>
        </div>
      )}
    </main>
  );
}

export function videoId(url: string): string | undefined {
  try {
    const u = new URL(url);
    const id =
      u.hostname === "youtu.be"
        ? u.pathname.slice(1)
        : ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(u.hostname)
          ? (u.searchParams.get("v") ?? u.pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1])
          : undefined;
    return /^[\w-]{11}$/.test(id ?? "") ? id : undefined;
  } catch {
    return undefined;
  }
}

export function ArticleContent({ post, onPlay }: { post: Post; onPlay?: () => void }) {
  const [playing, setPlaying] = useState(false);
  const id = videoId(post.youtube);
  return (
    <>
      <div className="space-y-4 text-base leading-7 break-words text-muted sm:leading-8 [&_a]:break-all [&_a]:text-accent [&_a]:underline [&_code]:break-words [&_h1]:text-2xl [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-ink [&_img]:max-w-full [&_img]:rounded-lg [&_ol]:list-decimal [&_ol]:pl-6 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-paper [&_pre]:p-3 [&_pre]:text-sm [&_ul]:list-disc [&_ul]:pl-6">
        <ReactMarkdown>{post.body}</ReactMarkdown>
      </div>
      {id &&
        (playing ? (
          <iframe
            title="YouTube video"
            className="mt-5 aspect-video w-full rounded-lg"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`}
          />
        ) : (
          <Button
            className="mt-5"
            onClick={() => {
              setPlaying(true);
              onPlay?.();
            }}
          >
            Play embedded video
          </Button>
        ))}
    </>
  );
}

export function Article() {
  const { slug } = useParams();
  const { state, mutateState } = useStore();
  const post = published(state.posts).find((p) => p.slug === slug);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [notice, setNotice] = useState("");
  const engage = useCallback(
    async (type: "views" | "likes" | "plays") => {
      if (!post) {
        return;
      }

      try {
        if (type === "views") {
          const res = await backendApi.vlog.recordView(post.id);
          mutateState((current) => ({
            ...current,
            posts: current.posts.map((currentPost) =>
              currentPost.id !== post.id
                ? currentPost
                : {
                    ...currentPost,
                    views: currentPost.views + 1,
                    events: [...currentPost.events, { date: res.date, type }],
                  },
            ),
          }));
          return;
        }

        if (type === "plays") {
          const res = await backendApi.vlog.recordPlay(post.id);
          mutateState((current) => ({
            ...current,
            posts: current.posts.map((currentPost) =>
              currentPost.id !== post.id
                ? currentPost
                : {
                    ...currentPost,
                    plays: currentPost.plays + 1,
                    events: [...currentPost.events, { date: res.date, type }],
                  },
            ),
          }));
          return;
        }

        const res = await backendApi.vlog.toggleLike(post.id);
        mutateState((current) => ({
          ...current,
          reacted: res.liked
            ? [...new Set([...current.reacted, post.id])]
            : current.reacted.filter((id) => id !== post.id),
          posts: current.posts.map((currentPost) =>
            currentPost.id !== post.id
              ? currentPost
              : {
                  ...currentPost,
                  likes: Math.max(0, currentPost.likes + (res.liked ? 1 : -1)),
                  events: [...currentPost.events, { date: res.date, type: "likes" }],
                },
          ),
        }));
      } catch {
        // Engagement errors should not disrupt reading.
      }
    },
    [post, mutateState],
  );
  useEffect(() => {
    if (post && !sessionStorage.getItem(`view:${post.id}`)) {
      sessionStorage.setItem(`view:${post.id}`, "1");
      void engage("views");
    }
  }, [engage, post]);
  if (!post) {
    return <Missing />;
  }
  return (
    <main className={`${shell} py-5 sm:py-8`}>
      <Link
        to="/vlog"
        className={btn({ variant: "ghost", className: "-ml-2 px-2 sm:ml-0 sm:px-4" })}
      >
        <ArrowLeft size={16} /> All entries
      </Link>
      <article className="mx-auto max-w-3xl py-4 sm:py-6">
        <Badge>{post.category || "Journal"} · Demonstration</Badge>
        <h1 className="my-3 text-2xl leading-tight font-extrabold tracking-tight break-words sm:my-4 sm:text-4xl lg:text-5xl">
          {post.title}
        </h1>
        <p className="mb-5 flex flex-wrap items-center gap-3 text-muted">
          {pretty(post.date)}{" "}
          <span className="inline-flex items-center gap-1.5">
            <Eye size={16} /> {post.views} views
          </span>
        </p>
        <Photo src={post.cover} alt="" className="mb-6 aspect-[2] w-full rounded-xl object-cover" />
        <p className="mb-5 text-lg font-semibold">{post.excerpt}</p>
        <ArticleContent key={post.id} post={post} onPlay={() => engage("plays")} />
        <Button
          className="mt-6"
          aria-pressed={state.reacted.includes(post.id)}
          onClick={() => engage("likes")}
        >
          <Heart size={17} fill={state.reacted.includes(post.id) ? "currentColor" : "none"} />{" "}
          {post.likes} likes
        </Button>
        <section className="mt-8 border-t border-line pt-6">
          <h2 className="text-2xl font-bold">Comments</h2>
          {state.comments
            .filter((c) => c.postId === post.id && c.status === "Approved")
            .map((c) => (
              <div key={c.id} className={`${panel} mt-3 p-4`}>
                <b>{c.name}</b>
                <p className="mt-1 text-muted">{c.text}</p>
              </div>
            ))}
          <form
            className="mt-5 grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim().length < 2 || text.trim().length < 5) {
                setNotice("Enter at least 2 characters for your name and 5 for your comment.");
                return;
              }
              const last = Number(sessionStorage.getItem("last-comment") || 0);

              if (Date.now() - last < 15000) {
                setNotice("Please wait a few seconds before posting again.");
                return;
              }

              void (async () => {
                try {
                  const res = await backendApi.vlog.submitComment(
                    post.id,
                    name.trim(),
                    text.trim(),
                  );
                  mutateState((s) => ({
                    ...s,
                    comments: [...s.comments, res.comment],
                  }));
                  sessionStorage.setItem("last-comment", String(Date.now()));
                  setText("");
                  setNotice("Comment submitted for moderation.");
                } catch (err) {
                  setNotice(err instanceof Error ? err.message : "Comment could not be submitted.");
                }
              })();
            }}
          >
            <Field label="Name">
              <input
                className={field}
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Comment">
              <textarea
                className={field}
                required
                minLength={5}
                maxLength={1000}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            {notice && <Notice>{notice}</Notice>}
            <Button type="submit" variant="primary" className="w-full sm:w-fit">
              Submit comment
            </Button>
          </form>
        </section>
      </article>
      <h2 className="mb-4 text-2xl font-bold">More from the journal</h2>
      <PostGrid
        posts={published(state.posts)
          .filter((p) => p.id !== post.id)
          .slice(0, 3)}
      />
    </main>
  );
}

export function Missing() {
  return (
    <main className={`${shell} grid min-h-[55vh] place-items-center py-12 text-center`}>
      <div>
        <MapPin size={34} className="mx-auto text-accent" />
        <p className="mt-4 font-bold text-accent">404</p>
        <h1 className="my-3 text-4xl font-extrabold tracking-tight">Page not found</h1>
        <p className="mb-5 text-muted">This page may have moved or isn’t publicly available.</p>
        <Link to="/" className={btn({ variant: "primary" })}>
          Back to home
        </Link>
      </div>
    </main>
  );
}

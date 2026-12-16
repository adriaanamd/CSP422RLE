-- OJT Journey PRD v1.2 — Encrypted vlog CMS posts, media, comments, and engagement analytics

CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  slug_hash text NOT NULL,
  status public.post_status NOT NULL DEFAULT 'Draft',
  pinned boolean NOT NULL DEFAULT false,
  payload_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_posts_practicum_slug UNIQUE (practicum_id, slug_hash)
);

CREATE INDEX IF NOT EXISTS idx_posts_status_pinned
  ON public.posts (practicum_id, status, pinned DESC, updated_at DESC);

CREATE TRIGGER trg_posts_updated_at
BEFORE UPDATE ON public.posts
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.post_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  post_id uuid REFERENCES public.posts(id) ON DELETE SET NULL,
  object_key text NOT NULL UNIQUE,
  checksum_sha256 text NOT NULL,
  payload_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  status public.comment_status NOT NULL DEFAULT 'Pending',
  payload_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  moderated_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_comments_post_status
  ON public.comments (post_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  visitor_hash text NOT NULL,
  event_date_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_post_visitor_reaction UNIQUE (post_id, visitor_hash)
);

CREATE TABLE IF NOT EXISTS public.post_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  visitor_hash text NOT NULL,
  event_date_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_post_views_post_created
  ON public.post_views (post_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.video_plays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  visitor_hash text NOT NULL,
  event_date_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_video_plays_post_created
  ON public.video_plays (post_id, created_at DESC);

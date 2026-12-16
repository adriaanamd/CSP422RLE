-- OJT Journey PRD v1.2 — Profiles, practicums, and immutable user membership

CREATE TABLE IF NOT EXISTS public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email_hash text NOT NULL UNIQUE,
  email_enc text NOT NULL,
  display_name_enc text NOT NULL,
  password_hash text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.practicums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  timezone_enc text NOT NULL,
  config_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_practicums_owner_id ON public.practicums (owner_id);

CREATE TRIGGER trg_practicums_updated_at
BEFORE UPDATE ON public.practicums
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.practicum_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.practicum_role NOT NULL,
  status public.member_status NOT NULL DEFAULT 'active',
  invited_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  revoked_at timestamptz,
  CONSTRAINT uq_practicum_member UNIQUE (practicum_id, user_id),
  CONSTRAINT chk_revoked_state CHECK (
    (status = 'active' AND revoked_at IS NULL) OR
    (status = 'revoked' AND revoked_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_practicum_members_user_active
  ON public.practicum_members (user_id, practicum_id)
  WHERE status = 'active' AND revoked_at IS NULL;

CREATE OR REPLACE FUNCTION public.is_practicum_member(target_practicum_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.practicum_members pm
    WHERE pm.practicum_id = target_practicum_id
      AND pm.user_id = auth.uid()
      AND pm.status = 'active'
      AND pm.revoked_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.is_practicum_owner(target_practicum_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.practicum_members pm
    WHERE pm.practicum_id = target_practicum_id
      AND pm.user_id = auth.uid()
      AND pm.role = 'student'
      AND pm.status = 'active'
      AND pm.revoked_at IS NULL
  );
$$;

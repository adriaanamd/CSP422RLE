-- OJT Journey PRD v1.2 — Email-bound single-use invitations and encrypted company profiles

CREATE TABLE IF NOT EXISTS public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  email_hash text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  email_enc text NOT NULL,
  status public.invitation_status NOT NULL DEFAULT 'Pending',
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  revoked_at timestamptz,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_invitation_dates CHECK (expires_at > created_at),
  CONSTRAINT chk_invitation_usage CHECK (
    (status = 'Pending' AND used_at IS NULL AND revoked_at IS NULL) OR
    (status = 'Accepted' AND used_at IS NOT NULL AND revoked_at IS NULL) OR
    (status = 'Revoked' AND revoked_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_invitations_practicum_created
  ON public.invitations (practicum_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_invitations_email_hash
  ON public.invitations (practicum_id, email_hash);

CREATE TABLE IF NOT EXISTS public.company_profiles (
  practicum_id uuid PRIMARY KEY REFERENCES public.practicums(id) ON DELETE CASCADE,
  profile_enc text NOT NULL,
  logo_object_key text,
  letterhead_enc text,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_company_profiles_updated_at
BEFORE UPDATE ON public.company_profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

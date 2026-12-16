-- OJT Journey PRD v1.2 — Encrypted daily attendance ledger and clock evidence revisions

CREATE TABLE IF NOT EXISTS public.attendance_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  work_date_hash text NOT NULL,
  payload_enc text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_attendance_work_date UNIQUE (practicum_id, work_date_hash)
);

CREATE INDEX IF NOT EXISTS idx_attendance_days_practicum_updated
  ON public.attendance_days (practicum_id, updated_at DESC);

CREATE TRIGGER trg_attendance_days_updated_at
BEFORE UPDATE ON public.attendance_days
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.clock_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  attendance_day_id uuid NOT NULL REFERENCES public.attendance_days(id) ON DELETE CASCADE,
  event_type public.evidence_event_type NOT NULL,
  object_key text NOT NULL UNIQUE,
  checksum_sha256 text NOT NULL,
  revision integer NOT NULL CHECK (revision >= 1),
  payload_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_clock_evidence_revision UNIQUE (attendance_day_id, event_type, revision)
);

CREATE INDEX IF NOT EXISTS idx_clock_evidence_day
  ON public.clock_evidence (attendance_day_id, event_type, revision DESC);

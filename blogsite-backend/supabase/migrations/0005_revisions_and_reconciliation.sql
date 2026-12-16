-- OJT Journey PRD v1.2 — Attendance revision history and official credit reconciliation records

CREATE TABLE IF NOT EXISTS public.attendance_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  attendance_day_id uuid NOT NULL REFERENCES public.attendance_days(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  payload_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_attendance_revisions_day
  ON public.attendance_revisions (attendance_day_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.reconciliation_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  attendance_day_id uuid NOT NULL REFERENCES public.attendance_days(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  payload_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_reconciliation_records_day
  ON public.reconciliation_records (attendance_day_id, created_at DESC);

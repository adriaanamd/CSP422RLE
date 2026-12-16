-- OJT Journey PRD v1.2 — Append-only audit log, reproducible report snapshots, and rate limits

CREATE TABLE IF NOT EXISTS public.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  entity_hash text NOT NULL,
  payload_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_audit_events_practicum_created
  ON public.audit_events (practicum_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON public.audit_events;
CREATE TRIGGER trg_audit_events_immutable
BEFORE UPDATE OR DELETE ON public.audit_events
FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_mutation();

CREATE TABLE IF NOT EXISTS public.report_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practicum_id uuid NOT NULL REFERENCES public.practicums(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  payload_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_report_snapshots_practicum_created
  ON public.report_snapshots (practicum_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.rate_limits (
  bucket_hash text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT timezone('utc', now()),
  hit_count integer NOT NULL DEFAULT 1
);

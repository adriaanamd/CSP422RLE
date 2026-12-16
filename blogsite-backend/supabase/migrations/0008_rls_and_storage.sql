-- OJT Journey PRD v1.2 — Strict Row-Level Security and encrypted storage buckets

DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'profiles',
    'practicums',
    'practicum_members',
    'invitations',
    'company_profiles',
    'attendance_days',
    'clock_evidence',
    'attendance_revisions',
    'reconciliation_records',
    'posts',
    'post_media',
    'comments',
    'reactions',
    'post_views',
    'video_plays',
    'audit_events',
    'report_snapshots',
    'rate_limits'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', tbl);
  END LOOP;
END $$;

-- Defense-in-depth RLS policies (Edge Functions operate with service_role and enforce RBAC)
CREATE POLICY service_role_all_profiles ON public.profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_practicums ON public.practicums
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_members ON public.practicum_members
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_invitations ON public.invitations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_company_profiles ON public.company_profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_attendance_days ON public.attendance_days
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_clock_evidence ON public.clock_evidence
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_attendance_revisions ON public.attendance_revisions
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_reconciliation_records ON public.reconciliation_records
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_posts ON public.posts
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_post_media ON public.post_media
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_comments ON public.comments
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_reactions ON public.reactions
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_post_views ON public.post_views
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_video_plays ON public.video_plays
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_audit_events ON public.audit_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_report_snapshots ON public.report_snapshots
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY service_role_all_rate_limits ON public.rate_limits
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Explicit storage buckets for encrypted evidence and public vlog media
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('clock-evidence', 'clock-evidence', false, 2097152, ARRAY['application/octet-stream']),
  ('vlog-media', 'vlog-media', false, 2097152, ARRAY['application/octet-stream'])
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

REVOKE ALL ON TABLE storage.objects FROM anon, authenticated;

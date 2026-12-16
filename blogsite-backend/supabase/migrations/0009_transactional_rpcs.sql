-- OJT Journey PRD v1.2 — Transactional PostgreSQL RPCs for Edge Functions

CREATE OR REPLACE FUNCTION public.increment_rate_limit(
  p_bucket_hash text,
  p_window_seconds integer,
  p_max_hits integer
)
RETURNS TABLE(allowed boolean, hit_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_window_start timestamptz := v_now - make_interval(secs => p_window_seconds);
  v_count integer;
BEGIN
  INSERT INTO public.rate_limits (bucket_hash, window_start, hit_count)
  VALUES (p_bucket_hash, v_now, 1)
  ON CONFLICT (bucket_hash) DO UPDATE
  SET
    window_start = CASE
      WHEN public.rate_limits.window_start < v_window_start THEN v_now
      ELSE public.rate_limits.window_start
    END,
    hit_count = CASE
      WHEN public.rate_limits.window_start < v_window_start THEN 1
      ELSE public.rate_limits.hit_count + 1
    END
  RETURNING public.rate_limits.hit_count INTO v_count;

  RETURN QUERY SELECT (v_count <= p_max_hits), v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_invitation_atomic(
  p_token_hash text,
  p_email_hash text,
  p_user_id uuid,
  p_display_name_enc text,
  p_email_enc text,
  p_password_hash text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invite public.invitations%ROWTYPE;
BEGIN
  SELECT * INTO v_invite
  FROM public.invitations
  WHERE token_hash = p_token_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found';
  END IF;

  IF v_invite.status <> 'Pending' OR v_invite.used_at IS NOT NULL OR v_invite.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Invitation no longer available';
  END IF;

  IF v_invite.expires_at <= timezone('utc', now()) THEN
    RAISE EXCEPTION 'Invitation expired';
  END IF;

  IF v_invite.email_hash <> p_email_hash THEN
    RAISE EXCEPTION 'Invitation email mismatch';
  END IF;

  UPDATE public.invitations
  SET status = 'Accepted', used_at = timezone('utc', now())
  WHERE id = v_invite.id;

  INSERT INTO public.profiles (user_id, email_hash, email_enc, display_name_enc, password_hash)
  VALUES (p_user_id, p_email_hash, p_email_enc, p_display_name_enc, p_password_hash)
  ON CONFLICT (user_id) DO UPDATE
  SET
    email_hash = EXCLUDED.email_hash,
    email_enc = EXCLUDED.email_enc,
    display_name_enc = EXCLUDED.display_name_enc,
    password_hash = EXCLUDED.password_hash;

  INSERT INTO public.practicum_members (practicum_id, user_id, role, status, invited_by, revoked_at)
  VALUES (v_invite.practicum_id, p_user_id, 'adviser', 'active', v_invite.created_by, NULL)
  ON CONFLICT (practicum_id, user_id) DO UPDATE
  SET role = 'adviser', status = 'active', revoked_at = NULL, invited_by = EXCLUDED.invited_by;

  RETURN v_invite.practicum_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_attendance_atomic(
  p_day_id uuid,
  p_practicum_id uuid,
  p_work_date_hash text,
  p_payload_enc text,
  p_expected_version integer,
  p_actor_id uuid,
  p_evidence_rows jsonb DEFAULT '[]'::jsonb,
  p_revision_payload_enc text DEFAULT NULL,
  p_reconciliation_payload_enc text DEFAULT NULL,
  p_audit_entity_hash text DEFAULT NULL,
  p_audit_payload_enc text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next_version integer;
  v_item jsonb;
BEGIN
  IF p_expected_version IS NULL THEN
    INSERT INTO public.attendance_days (id, practicum_id, work_date_hash, payload_enc, version)
    VALUES (p_day_id, p_practicum_id, p_work_date_hash, p_payload_enc, 1)
    RETURNING version INTO v_next_version;
  ELSE
    UPDATE public.attendance_days
    SET
      work_date_hash = p_work_date_hash,
      payload_enc = p_payload_enc,
      version = version + 1
    WHERE id = p_day_id
      AND practicum_id = p_practicum_id
      AND version = p_expected_version
    RETURNING version INTO v_next_version;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'This record changed. Reopen it and try again.';
    END IF;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_evidence_rows, '[]'::jsonb)) LOOP
    INSERT INTO public.clock_evidence (
      id,
      practicum_id,
      attendance_day_id,
      event_type,
      object_key,
      checksum_sha256,
      revision,
      payload_enc
    )
    VALUES (
      (v_item->>'id')::uuid,
      p_practicum_id,
      p_day_id,
      (v_item->>'event_type')::public.evidence_event_type,
      v_item->>'object_key',
      v_item->>'checksum_sha256',
      (v_item->>'revision')::integer,
      v_item->>'payload_enc'
    );
  END LOOP;

  IF p_revision_payload_enc IS NOT NULL THEN
    INSERT INTO public.attendance_revisions (practicum_id, attendance_day_id, actor_id, payload_enc)
    VALUES (p_practicum_id, p_day_id, p_actor_id, p_revision_payload_enc);
  END IF;

  IF p_reconciliation_payload_enc IS NOT NULL THEN
    INSERT INTO public.reconciliation_records (practicum_id, attendance_day_id, actor_id, payload_enc)
    VALUES (p_practicum_id, p_day_id, p_actor_id, p_reconciliation_payload_enc);
  END IF;

  IF p_audit_payload_enc IS NOT NULL AND p_audit_entity_hash IS NOT NULL THEN
    INSERT INTO public.audit_events (practicum_id, actor_id, entity_hash, payload_enc)
    VALUES (p_practicum_id, p_actor_id, p_audit_entity_hash, p_audit_payload_enc);
  END IF;

  RETURN v_next_version;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_invitation_atomic(text, text, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_attendance_atomic(uuid, uuid, text, text, integer, uuid, jsonb, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_rate_limit(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_invitation_atomic(text, text, uuid, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_attendance_atomic(uuid, uuid, text, text, integer, uuid, jsonb, text, text, text, text) TO service_role;

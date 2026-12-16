# OJT Journey — Product Requirements Document
Version 1.2 • Draft • December 16, 2026

## 1. Purpose
A personal Practicum II attendance ledger, adviser monitoring portal, public landing page and internship vlog CMS. Target: 400 credited hours, configurable subject to institutional rules. The ledger supplements, rather than replaces, official attendance records.

## 2. Reference and CMS parity
Reference: https://github.com/adriaanamd/ojtblogsitenew (master). The README, application routes, package manifest, admin page, public index and initial migration were inspected. This is a feature-parity baseline, not a complete code/security audit.

The CMS must preserve the existing documented capabilities: rich/Markdown-style posts, title, slug, excerpt, cover image, YouTube embedding and play tracking, drafts/publishing, edit/delete, pinned posts, search, pagination, likes, comments, moderation, view counts, aggregate admin analytics, individual post analytics, activity logs, responsive dark/light theme. Existing admin tabs include dashboard, posts, comments and activity logs. Implement parity before final CMS acceptance; tracker can ship first. Add explicit draft-by-default and preview; sanitize content. Public engagement endpoints must be rate-limited; comments require moderation before display. Do not expose raw IPs or private analytics. Verify actual old behavior during implementation; README claims are not proof of every feature working.

## 3. Roles and registration (P0)
- Student/owner: full ledger management, clock events, evidence, company settings, reports, CMS and account invitation.
- Sir Kenneth/adviser: independently registers and verifies his email using a single-use invitation tied to his approved email; read-only access to ledger, evidence, progress and reports. No CMS management or editing attendance. Approval/sign-off is not assumed.
- Public/other authenticated users: published vlog and landing page only; no ledger, evidence, attendance aggregates or exports.
- Enforce membership using immutable user IDs, explicit roles, server authorization and RLS. No self-assigned adviser roles or generic authenticated access. Revocation blocks future requests; short-lived signed URLs expire independently. No open privileged signup.

## 4. Routes
Public: `/`, `/about`, `/vlog`, `/vlog/:slug`, `/login`, `/register` (invitation only). Protected: `/dashboard`, `/dashboard/ledger`, `/dashboard/reports`, `/dashboard/settings/company`, `/dashboard/vlog`, `/dashboard/vlog/analytics`, `/dashboard/vlog/comments`, `/dashboard/audit`. Adviser uses read-only dashboard/ledger/reports. Optional legacy `/post/:slug` redirect. Landing: brief intro, program, journal link and latest published posts; no live attendance or progress.

## 5. Daily timekeeping (P0)
One daily attendance record per local work date (Asia/Manila); support explicit overnight end dates. Store UTC timestamps and integer minutes. Required time-in and time-out, each with its own required readable clock evidence image. Owner may use current server-recorded clock event or enter a correction with reason and audit history; preserve reported event time and server receipt time separately. An incomplete entry can be saved but cannot count as a completed day. Time-out must follow time-in; reject overlaps, duplicate submissions, invalid breaks and unreasonable durations. Preserve evidence revisions rather than overwrite. No fabricated evidence; an image alone does not establish authenticity or official approval.

Per-day noon break selector: Yes/No required. Yes defaults to a configurable 60 minutes (editable to actual eligible break duration); No sets zero noon-break minutes. Other unpaid breaks may be recorded separately. Do not deduct twice. No-break choice must reflect actual work and applicable rules, not encourage skipping breaks. Net minutes = elapsed minutes minus all unpaid breaks. Track logged, pending/reconciled and credited minutes separately; credited hours require reconciliation against official records, not merely images. Remaining = max(0, target - credited). Daily caps/weekend rules configurable after confirmation.

## 6. Evidence pipeline (P0)
Capture or select image → preview/readability check → compress in frontend or proposed Web Worker (server fallback if necessary) → validate final bytes and decoded image → upload to private S3 → finalize attendance event. Maximum 2,000,000 bytes per image (proposed interpretation of 2 MB). JPEG/WebP/PNG allowlist; reject corrupt or oversized files, strip unnecessary EXIF/location metadata, preserve readable clock. Never upload original oversized image to S3. Use authenticated backend to issue constrained presigned POST with content-length-range or proxy validated upload; validate stored size/type and checksum before finalizing. Unique object keys, encryption, block public access, short-lived authorized download URLs, no AWS secrets in client. Retry safely; incomplete uploads do not finalize clock event; clean orphan objects. Keep separate public vlog media storage. Store object key, event type, bytes, MIME, checksum, upload time and revision. Avoid capturing confidential screens or people. Define retention with adviser/company.

## 7. Dashboard and ledger (P0)
Display logged/credited/remaining hours, target, pending days, completed days, cumulative progress, daily rows and date filtering. Rows show date, time-in, time-out, noon break, other breaks, net/credited hours, evidence thumbnails and status. Adviser can inspect both images and export reports, but cannot alter records. Owner corrections require reason; audit records include actor, old/new values and timestamp. Public users cannot query even aggregate ledger data.

## 8. Customizable company and practicum profile (P0)
Owner-editable company name, address, department, internship position, supervisor name/title, optional contact details and logo, placement start/end dates, student name/ID, program/section, adviser, target hours, break default and credit policy. Private by default; public description is separately curated. Snapshot company/profile details in generated report metadata so past reports remain reproducible. Do not hardcode Titus or any placement.

## 9. Reports (P0)
Export PDF and CSV. PDF paper selector: A4 (210 × 297 mm) or Long (8.5 × 13 in / 215.9 × 330.2 mm, proposed; confirm school definition). Use supplied Gordon College CCS letterhead image `image1.webp` (1308 × 1999 px) as source for header and footer; extract bands, preserve aspect ratio and place independently on each page, not stretch whole image. Include both logos, college heading, program strip and contact/footer graphics. Reserve body margins and repeat table headers; no clipping or overlap. Template use subject to institutional permission; label student-generated and leave signature lines blank. No claim of official issuance or automatic certification.

Report options: date range, attendance ledger, cumulative summary, optional evidence appendix with paired images, timestamps and dates. Body: student/company/adviser details, period, daily date/in/out/noon break/other breaks/net and credited hours/status, totals and generated timestamp. Evidence appendix optional for privacy and file size; images readable and paginated. CSV matches filtered ledger totals. Both authorized users may export; no public URLs. Test A4 and Long printing at actual size. PDF layout is specified here, not implemented.

## 10. Data model
- profiles(user_id, display_name); practicum_members(practicum_id,user_id,role); invitations(email,token_hash,expires_at,used_at)
- practicums(id,owner_id,target_minutes,timezone,start_date,end_date); company_profiles(practicum_id,company_name,address,department,position,supervisor,contact,logo_key)
- attendance_days(id,practicum_id,work_date,in_at,out_at,noon_break_enabled,noon_break_minutes,other_break_minutes,status,credited_minutes)
- clock_evidence(id,attendance_day_id,event_type,object_key,size_bytes,mime,checksum,reported_at,received_at,revision)
- attendance_revisions(id,attendance_day_id,actor_id,reason,before,after,created_at); reconciliation_records(id,attendance_day_id,credited_minutes,external_reference,created_at)
- posts, post_media, comments, reactions, post_views, video_plays, audit_events; report_snapshots (filters, profile snapshot, totals, generated_at, actor_id)

Use constraints, indexes, unique daily keys, transactional finalization, append-only audit events and explicit RLS. Do not port broad policies from historical migration (all authenticated users could manage posts; anonymous users could insert logs). Later migration security was not fully audited.

## 11. Architecture and quality gates
Proposed modular monolith: React/TypeScript/Vite, Tailwind/shadcn, React Router, TanStack Query, Supabase Auth/PostgreSQL/RLS, trusted API/Edge Functions for S3 and privileged operations, AWS S3, PDF generation (existing repo includes jsPDF/jsPDF-AutoTable), Playwright Test (exclusive testing framework), GitHub Actions, Vercel. No microservices needed. CI requires lint, typecheck, production build validation and all required Playwright tests to pass before merge and production deployment. Static checks are not additional testing frameworks. Separate staging and production, secrets server-side, backup and restore procedures.

## 12. Acceptance tests

Mandatory: all automated tests use @playwright/test, including pure-function unit tests, APIRequestContext API tests, integration/RLS tests, browser E2E tests, security regressions, visual regressions and PDF export assertions. No Vitest, Jest, Cypress or React Testing Library. Use isolated test database and S3 resources, deterministic fixtures, and Chromium, Firefox and WebKit projects with mobile and desktop viewports. Retain failure traces, screenshots and HTML reports. Retries must not conceal failures; required tests must pass before merging or deploying. PDF parsing and image inspection libraries may be used as test helpers, not as separate test frameworks.

1. Invited adviser registers and sees ledger; wrong email, anonymous and unrelated accounts cannot read records or images even via direct API.
2. Adviser cannot modify attendance, settings or CMS.
3. Time-in without evidence fails finalization; time-out without separate evidence cannot complete a day.
4. Oversized/corrupt image is rejected or compressed before S3; final object <=2,000,000 bytes and readable.
5. 08:00–17:00 with 60-minute noon break = 480 minutes; without break = 540 minutes before credit policy. Changing toggle updates totals and audit.
6. Overnight, overlap, duplicate request, retry, invalid break and failed upload handled correctly.
7. Evidence replacement creates revision; old credited status is reconciled again if necessary.
8. Company changes appear in new reports; old snapshots retain prior details.
9. A4 and Long PDFs repeat letterhead/footer, preserve margins, paginate and match ledger totals; optional evidence appendix readable.
10. Draft posts inaccessible publicly; publish/edit/pin/search/paginate, YouTube tracking, comments/likes/moderation and analytics meet reference parity.
11. Public site never exposes ledger aggregates or evidence; audit events cannot be forged by anonymous users.

## 13. Delivery
Phase 1: invitation/auth/RLS, company settings, landing, daily attendance/evidence, dashboard and adviser read-only access. Phase 2: report exports, letterhead and evidence appendix, reconciliation and audit tests. Phase 3: full vlog CMS parity and security hardening. All P0 tracker/report functions required before practicum use; CMS parity required for complete product release.

## 14. Open decisions
Confirm meaning of 'weser' (Web Worker assumed), Long paper dimensions, exact noon-break default, acceptable clock evidence type and correction rules, official credit rules, adviser email and institutional permission for letterhead. No adviser approval power assumed. No Gmail integration, GPS, biometrics, payroll or public ledger in scope. Working name and remaining stack are proposals, not confirmed decisions. Playwright-only testing is a confirmed requirement.

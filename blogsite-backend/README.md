# CSP422RLE - CS Praacticum 2 LAB/RLE — Backend (`blogsite-backend`)

Strict Supabase Edge Functions backend implementing the OJT Journey PRD v1.2.

## Security Architecture

- **Zero direct frontend DB queries**: All client communication passes strictly through Supabase Edge Functions under `supabase/functions/`. PostgREST direct access is locked down by RLS.
- **AES-256-GCM transport**: Every Edge Function endpoint uses an ECDH P-256 + HKDF-SHA-256 handshake (`transport-handshake`) to negotiate an ephemeral AES-256-GCM channel key. All request and response payloads (including binary evidence uploads/downloads) are encrypted with AES-256-GCM.
- **Encryption & hashing at rest**: Domain payloads and storage objects are encrypted with AES-256-GCM (`DATA_ENCRYPTION_KEY`) using row/object-bound AAD. Passwords use PBKDF2-SHA-256 (310,000 iterations), tokens use SHA-256, and lookup columns use HMAC-SHA-256 blind indexes (`BLIND_INDEX_KEY`).

## Setup & Deployment

1. Copy `.env.example` to `.env` and populate your Supabase project secrets and keys.
2. Push migrations: `supabase db push`
3. Set Edge Function secrets:
   - `DATA_ENCRYPTION_KEY` (32-byte base64url or 64-char hex)
   - `TRANSPORT_SEAL_KEY` (32-byte base64url or 64-char hex)
   - `BLIND_INDEX_KEY` (32-byte base64url or 64-char hex)
   - `ALLOWED_ORIGINS` (comma-separated origins, e.g. `https://your-app.vercel.app,https://your-app-*.vercel.app`)
4. Deploy Edge Functions: `supabase functions deploy --import-map supabase/functions/deno.json`
5. Seed owner account: `npm run seed` (reads `SEED_OWNER_EMAIL` and `SEED_OWNER_PASSWORD` from `.env`).

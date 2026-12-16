# OJT Journey

A frontend-only Practicum II attendance workspace, adviser monitoring portal, and public internship journal. All article and attendance fixtures are demonstrations, not official records.

## Run locally

```sh
npm install
npm run dev
npm run lint
npm run build
```

The root `package.json` only delegates workspace commands. Frontend dependencies and `node_modules` belong to `blogsite-frontend/`. The equivalent pnpm setup is `pnpm install:frontend`.

Open `/login` and select **Student demo** or **Adviser demo** to autofill credentials. The student can record time, reconcile credit against external references, manage reports and settings, and publish articles. The adviser can inspect attendance and export reports without editing records.

The application currently uses local mock data and browser storage. Supabase is reserved under `backend/supabase` for a later task; this migration does not add server queries.

## Architecture

- `blogsite-frontend/src/routes` owns TanStack Start file-based routing.
- `blogsite-frontend/src/app` owns providers and the root layout.
- `blogsite-frontend/src/features` owns screens and workflows.
- `blogsite-frontend/src/services` owns the mock repository and browser storage adapters.
- `blogsite-frontend/src/mocks` owns starter data.
- `blogsite-frontend/package.json` owns frontend dependencies and development tooling.
- `backend/supabase` is the future backend boundary.

## Persistence and privacy

- LocalStorage holds the demo workspace, UI preferences, simulated sessions, and the eight most recent report snapshots. IndexedDB holds private evidence blobs. Clearing site data resets the demo.
- Times are entered in Asia/Manila and serialized in UTC. The ledger tracks logged and credited minutes separately. Seeded rows intentionally do not include fake clock evidence.
- Upload only non-sensitive test images. Client-side role guards, simulated credentials, audit entries, local moderation, and rate limits are not security boundaries.

## Playwright

```sh
npm run playwright:install
npm test
```

The test runner produces an HTML report and retains traces and screenshots on failure. Use `pnpm test:chromium` for the installed Chromium project.

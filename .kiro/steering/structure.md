---
inclusion: always
---

# Structure

- src/app: routes. Public pages at the root, patient pages under /patient, doctor pages under /doctor, auth under /auth.

- src/components: shared UI, with small primitives in src/components/ui.

- src/lib/supabase: client.ts (browser) and server.ts (server).

- src/lib/ai: the only place that calls an AI model.

- src/lib/domain: pure business logic (booking rules, access rules) with no framework imports.

- public/brand: CureSync brand files. Not covered by the MIT licence.

- supabase/migrations and supabase/seed.sql: database schema and demo data.

- Tests sit next to the code they test: name.test.ts for unit tests, name.prop.test.ts for property-based tests.

- _private/ holds my personal notes and is git-ignored. Never read it, write to it, or mention it in public files.

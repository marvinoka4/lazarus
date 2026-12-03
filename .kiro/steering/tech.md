---
inclusion: always
---

# Tech

- Next.js App Router, TypeScript in strict mode, Tailwind CSS, Geist font via next/font. Mobile-first layouts.

- Supabase: Postgres, Auth and Storage. Row Level Security is enabled on every table, and every table has explicit policies. Use @supabase/ssr for server and browser clients.

- Every new table needs explicit grants in its migration: service_role gets select, insert, update and delete; authenticated gets only what its RLS policies need; anon gets nothing. This Supabase project does not grant table privileges by default.
- Database changes go in SQL migration files under supabase/migrations. Demo data comes from scripts/seed.ts (npm run seed) and is entirely fictional.

- Validate all input with zod at the server boundary. Secrets and service keys are only used on the server.

- AI calls go through one server-side module (src/lib/ai) so the provider can be swapped. Provider: the Anthropic API (model claude-haiku-5-5) via the official @anthropic-ai/sdk, with ANTHROPIC_API_KEY as a server-only env var.

- Video: Daily Prebuilt embed (free tier), finalised in the consultation spec.

- Tests: Vitest for unit tests, fast-check for property-based tests. Business rules (booking, access) live in pure functions that are easy to test.

- Hosting: Vercel. Free Supabase projects pause after a week without activity, so before deploying add a daily keep-alive (Vercel cron) that touches the database.

- Use free tiers only. Ask me before adding any paid service or any dependency that is not clearly needed.

- Never run git commit or git push. I make all commits myself; suggest a commit message instead.

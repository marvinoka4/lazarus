-- 0002_service_role_grants.sql
-- The seed script and the cron job use the service role. Tables
-- created in the SQL editor did not give that role any privileges,
-- so writes failed with "permission denied for table profiles".
-- The service role bypasses row level security, but it still needs
-- table privileges. These grants are safe to run more than once.

grant usage on schema public to service_role;

grant select, insert, update, delete
on public.profiles, public.doctors, public.availability_slots
to service_role;

-- Signed-in users need table privileges too, or every query fails
-- with "permission denied" before row level security is checked.
-- These grants only let the policies run: the policies in 0001 still
-- decide which rows each user can see or change, and the column-level
-- update grants from 0001 still limit what profiles and doctors rows
-- can be changed. The anon role gets nothing, as designed.

grant usage on schema public to authenticated;

grant select on public.profiles, public.doctors, public.availability_slots
to authenticated;

grant insert, update, delete on public.availability_slots
to authenticated;

-- Supabase ships an `extensions` schema; stock Postgres needs it before the migrations run.
create schema if not exists extensions;

-- Supabase's historical defaults: API roles may use `public` and get every privilege on new
-- tables and functions there. Reproduced so a missing revoke in a migration fails the tests.
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

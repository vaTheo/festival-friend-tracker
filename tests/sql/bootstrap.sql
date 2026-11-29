-- Supabase ships an `extensions` schema; stock Postgres needs it before the migrations run.
create schema if not exists extensions;

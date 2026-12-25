-- The target rep range per exercise. These columns were first added by hand, so
-- where they already exist this does nothing.
alter table public.routine_exercises
  add column if not exists rep_min integer,
  add column if not exists rep_max integer;

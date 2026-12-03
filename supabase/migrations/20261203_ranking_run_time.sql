-- Persistência do resultado completo da run no ranking online.
-- Idempotente para bases que já possuem a tabela public.rankings.
ALTER TABLE public.rankings
  ADD COLUMN IF NOT EXISTS time_seconds integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS level integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS kills integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS scenario text NOT NULL DEFAULT '';

ALTER TABLE public.rankings
  DROP CONSTRAINT IF EXISTS rankings_time_seconds_check,
  DROP CONSTRAINT IF EXISTS rankings_level_check,
  DROP CONSTRAINT IF EXISTS rankings_kills_check;

ALTER TABLE public.rankings
  ADD CONSTRAINT rankings_time_seconds_check CHECK (time_seconds >= 0 AND time_seconds <= 21600),
  ADD CONSTRAINT rankings_level_check CHECK (level >= 1),
  ADD CONSTRAINT rankings_kills_check CHECK (kills >= 0);

NOTIFY pgrst, 'reload schema';

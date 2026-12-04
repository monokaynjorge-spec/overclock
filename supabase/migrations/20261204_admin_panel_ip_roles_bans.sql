-- IPs, papéis, bloqueios, sessões administrativas e operações de ranking.
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS signup_ip inet,
  ADD COLUMN IF NOT EXISTS last_ip inet,
  ADD COLUMN IF NOT EXISTS last_login_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'player',
  ADD COLUMN IF NOT EXISTS playtime_ranking_hidden boolean NOT NULL DEFAULT false;

UPDATE public.players SET is_blocked = false WHERE is_blocked IS NULL;
UPDATE public.players SET role = 'player' WHERE role IS NULL OR role NOT IN ('player', 'moderator', 'admin');

ALTER TABLE public.players
  ALTER COLUMN is_blocked SET DEFAULT false,
  ALTER COLUMN is_blocked SET NOT NULL,
  ALTER COLUMN role SET DEFAULT 'player',
  ALTER COLUMN role SET NOT NULL,
  ALTER COLUMN playtime_ranking_hidden SET DEFAULT false,
  ALTER COLUMN playtime_ranking_hidden SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.players'::regclass AND conname = 'players_role_allowed_check'
  ) THEN
    ALTER TABLE public.players ADD CONSTRAINT players_role_allowed_check
      CHECK (role IN ('player', 'moderator', 'admin'));
  END IF;
END;
$$;

-- As colunas de IP nunca devem ser consultáveis pelas roles públicas do PostgREST.
REVOKE ALL (signup_ip, last_ip, last_login_at) ON TABLE public.players FROM PUBLIC, anon, authenticated;
-- O jogo acessa players exclusivamente pelo backend com service_role; não exponha
-- hash de senha, IP ou dados de conta por acesso direto via PostgREST.
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.players FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.players TO service_role;

CREATE TABLE IF NOT EXISTS public.admin_live_sessions (
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  session_id text NOT NULL CHECK (length(session_id) BETWEEN 8 AND 80),
  player_name text NOT NULL,
  client_ip inet,
  game_state text NOT NULL CHECK (game_state IN ('MENU', 'PLAYING', 'PAUSED', 'LEVEL_UP', 'GAME_OVER')),
  scenario text NOT NULL DEFAULT '',
  wave integer NOT NULL DEFAULT 0 CHECK (wave BETWEEN 0 AND 100000),
  level integer NOT NULL DEFAULT 0 CHECK (level BETWEEN 0 AND 10000),
  kills integer NOT NULL DEFAULT 0 CHECK (kills BETWEEN 0 AND 500000),
  score integer NOT NULL DEFAULT 0 CHECK (score BETWEEN 0 AND 2000000000),
  elapsed_seconds integer NOT NULL DEFAULT 0 CHECK (elapsed_seconds BETWEEN 0 AND 21600),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, session_id)
);

CREATE INDEX IF NOT EXISTS admin_live_sessions_last_seen_idx
  ON public.admin_live_sessions (last_seen_at DESC);
ALTER TABLE public.admin_live_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_live_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.admin_live_sessions TO service_role;

-- A conta Admin é provisionada com um hash inválido provisório. O hash scrypt
-- compatível é definido privadamente no banco após a migration; nenhum segredo
-- ou hash de senha é incluído nesta migration versionada.
INSERT INTO public.players (username, username_lower, password_hash, coins, is_blocked, role)
VALUES ('Admin', 'admin', 'UNSET', 0, false, 'admin')
ON CONFLICT (username_lower) DO UPDATE
SET username = 'Admin', is_blocked = false, role = 'admin';

CREATE OR REPLACE FUNCTION public.admin_wipe_rankings()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  removed_runs integer;
  reset_players integer;
BEGIN
  DELETE FROM public.rankings;
  GET DIAGNOSTICS removed_runs = ROW_COUNT;

  UPDATE public.players
  SET total_playtime_seconds = 0, playtime_ranking_hidden = false;
  GET DIAGNOSTICS reset_players = ROW_COUNT;

  RETURN jsonb_build_object(
    'ok', true,
    'removed_runs', removed_runs,
    'reset_playtime_accounts', reset_players
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_wipe_rankings() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_wipe_rankings() TO service_role;

NOTIFY pgrst, 'reload schema';

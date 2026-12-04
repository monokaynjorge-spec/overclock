-- Persistência independente do tempo ativo: a chave composta impede duplicação
-- tanto pela claim dedicada de playtime quanto pela claim legada de moedas.
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS total_playtime_seconds integer NOT NULL DEFAULT 0;

UPDATE public.players
SET total_playtime_seconds = 0
WHERE total_playtime_seconds IS NULL;

ALTER TABLE public.players
  ALTER COLUMN total_playtime_seconds SET DEFAULT 0,
  ALTER COLUMN total_playtime_seconds SET NOT NULL;

CREATE TABLE IF NOT EXISTS public.playtime_run_claims (
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  run_id text NOT NULL,
  elapsed_seconds integer NOT NULL CHECK (elapsed_seconds >= 0 AND elapsed_seconds <= 21600),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, run_id)
);

ALTER TABLE public.playtime_run_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.playtime_run_claims FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.playtime_run_claims TO service_role;

CREATE OR REPLACE FUNCTION public.claim_run_playtime(
  p_player_id uuid,
  p_run_id text,
  p_elapsed_seconds integer
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted_count integer;
  total_seconds integer;
BEGIN
  IF p_run_id IS NULL OR length(p_run_id) < 20 OR length(p_run_id) > 80
     OR p_elapsed_seconds IS NULL OR p_elapsed_seconds < 0 OR p_elapsed_seconds > 21600 THEN
    RAISE EXCEPTION 'invalid_playtime_payload' USING ERRCODE = '22023';
  END IF;

  IF auth.role() = 'authenticated' AND (auth.uid() IS NULL OR auth.uid() <> p_player_id) THEN
    RAISE EXCEPTION 'player_mismatch' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found' USING ERRCODE = 'P0002'; END IF;

  INSERT INTO public.playtime_run_claims (player_id, run_id, elapsed_seconds)
  VALUES (p_player_id, p_run_id, p_elapsed_seconds)
  ON CONFLICT (player_id, run_id) DO NOTHING;
  GET DIAGNOSTICS inserted_count = ROW_COUNT;

  IF inserted_count = 1 THEN
    UPDATE public.players
    SET total_playtime_seconds = total_playtime_seconds + LEAST(p_elapsed_seconds, 21600)
    WHERE id = p_player_id
    RETURNING total_playtime_seconds INTO total_seconds;
  ELSE
    SELECT total_playtime_seconds INTO total_seconds
    FROM public.players WHERE id = p_player_id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'idempotent', inserted_count = 0,
    'total_playtime_seconds', COALESCE(total_seconds, 0)
  );
END;
$$;

-- A claim antiga de coins também chama a função comum: clientes ainda abertos
-- durante o deploy não perdem tempo e uma chamada paralela não duplica a soma.
CREATE OR REPLACE FUNCTION public.claim_run_coins(
  p_player_id uuid,
  p_run_id text,
  p_claimed_coins integer,
  p_elapsed_seconds integer,
  p_kills integer
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  player_row public.players%ROWTYPE;
  prior_claim public.coin_run_claims%ROWTYPE;
  max_allowed integer;
  starting_coins integer;
BEGIN
  IF p_run_id IS NULL OR length(p_run_id) < 20 OR length(p_run_id) > 80
     OR p_claimed_coins IS NULL OR p_claimed_coins < 0 OR p_claimed_coins > 250
     OR p_elapsed_seconds IS NULL OR p_elapsed_seconds < 0 OR p_elapsed_seconds > 21600
     OR p_kills IS NULL OR p_kills < 0 OR p_kills > 50000 THEN
    RAISE EXCEPTION 'invalid_claim_payload' USING ERRCODE = '22023';
  END IF;

  IF auth.role() = 'authenticated' AND (auth.uid() IS NULL OR auth.uid() <> p_player_id) THEN
    RAISE EXCEPTION 'player_mismatch' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO player_row FROM public.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found' USING ERRCODE = 'P0002'; END IF;

  IF lower(trim(player_row.username)) = 'jorgekayaki' THEN
    starting_coins := COALESCE(player_row.coins, 500);
  ELSE
    starting_coins := COALESCE(player_row.coins, 0);
  END IF;

  SELECT * INTO prior_claim FROM public.coin_run_claims
  WHERE player_id = p_player_id AND run_id = p_run_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', true, 'idempotent', true, 'applied', 0,
      'coins', starting_coins, 'total_playtime_seconds', player_row.total_playtime_seconds,
      'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
    );
  END IF;

  max_allowed := LEAST(250, GREATEST(5,
    FLOOR(p_elapsed_seconds / 10.0)::integer + FLOOR(p_kills * 0.75)::integer
  ));
  IF p_claimed_coins > max_allowed THEN
    RAISE EXCEPTION 'claim_exceeds_run_limit' USING ERRCODE = '22023';
  END IF;

  -- Soma de playtime isolada da economia e idempotente para esta mesma run.
  PERFORM public.claim_run_playtime(p_player_id, p_run_id, p_elapsed_seconds);
  SELECT * INTO player_row FROM public.players WHERE id = p_player_id FOR UPDATE;
  IF lower(trim(player_row.username)) = 'jorgekayaki' THEN
    starting_coins := COALESCE(player_row.coins, 500);
  ELSE
    starting_coins := COALESCE(player_row.coins, 0);
  END IF;

  INSERT INTO public.coin_run_claims (player_id, run_id, amount, elapsed_seconds, kills)
  VALUES (p_player_id, p_run_id, p_claimed_coins, p_elapsed_seconds, p_kills);

  UPDATE public.players
  SET coins = starting_coins + p_claimed_coins
  WHERE id = p_player_id
  RETURNING * INTO player_row;

  RETURN jsonb_build_object(
    'ok', true, 'idempotent', false, 'applied', p_claimed_coins,
    'coins', player_row.coins, 'total_playtime_seconds', player_row.total_playtime_seconds,
    'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_run_playtime(uuid, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_run_coins(uuid, text, integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_run_playtime(uuid, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.claim_run_coins(uuid, text, integer, integer, integer) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

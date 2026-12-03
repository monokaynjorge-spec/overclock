-- Corrige a persistência das moedas da Run.
-- A claim continua limitada a uma vez por run e a 250 moedas, mas não rejeita
-- uma Run curta apenas porque a fórmula anterior estimava zero moedas.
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
      'coins', starting_coins, 'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
    );
  END IF;

  -- O mínimo de 5 cobre drops legítimos de uma Run curta. O teto continua em 250.
  max_allowed := LEAST(250, GREATEST(5,
    FLOOR(p_elapsed_seconds / 10.0)::integer + FLOOR(p_kills * 0.75)::integer
  ));
  IF p_claimed_coins > max_allowed THEN
    RAISE EXCEPTION 'claim_exceeds_run_limit' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.coin_run_claims (player_id, run_id, amount, elapsed_seconds, kills)
  VALUES (p_player_id, p_run_id, p_claimed_coins, p_elapsed_seconds, p_kills);

  UPDATE public.players
  SET coins = starting_coins + p_claimed_coins
  WHERE id = p_player_id
  RETURNING * INTO player_row;

  RETURN jsonb_build_object(
    'ok', true, 'idempotent', false, 'applied', p_claimed_coins,
    'coins', player_row.coins, 'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
  );
END;
$$;

NOTIFY pgrst, 'reload schema';

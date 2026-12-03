-- Economia aberta a todos os jogadores autenticados.
-- A restrição BETA continua apenas na Grocery Store (buy_store_item) e no Profile 1.
-- 1) Normaliza saldos nulos: JorgeKayaki mantém 500, as demais contas começam em 0.
UPDATE public.players
SET coins = CASE WHEN lower(trim(username)) = 'jorgekayaki' THEN 500 ELSE 0 END
WHERE coins IS NULL;

UPDATE public.players SET coins = 0 WHERE coins < 0;

ALTER TABLE public.players
  ALTER COLUMN coins SET DEFAULT 0,
  ALTER COLUMN coins SET NOT NULL;

-- 2) claim_run_coins passa a aceitar qualquer jogador autenticado.
-- O run_id único por run continua garantindo idempotência, e o backend sempre
-- envia o player_id do token de sessão (nunca um id vindo do cliente).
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

  -- Chamadas diretas com JWT só podem reivindicar para o próprio jogador.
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

REVOKE ALL ON FUNCTION public.claim_run_coins(uuid, text, integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_run_coins(uuid, text, integer, integer, integer) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

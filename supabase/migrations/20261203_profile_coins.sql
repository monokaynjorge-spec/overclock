-- Progressão persistente: saldo, inventário, Profile 1 e operações atômicas.
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS coins integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unlocked_items jsonb NOT NULL DEFAULT '["base_m_adult","base_f_adult","hair_m_1","hair_f_1","outfit_m_1","outfit_f_1","weapon_default"]'::jsonb,
  ADD COLUMN IF NOT EXISTS profiles jsonb NOT NULL DEFAULT '{"profile1":{"gender":"male","baseId":"base_m_adult","outfitId":"outfit_m_1","hairId":"hair_m_1","weaponId":"weapon_default"}}'::jsonb;

UPDATE public.players SET coins = 0 WHERE coins IS NULL;
UPDATE public.players
SET unlocked_items = '["base_m_adult","base_f_adult","hair_m_1","hair_f_1","outfit_m_1","outfit_f_1","weapon_default"]'::jsonb
WHERE unlocked_items IS NULL OR jsonb_typeof(unlocked_items) <> 'array';
UPDATE public.players
SET profiles = '{"profile1":{"gender":"male","baseId":"base_m_adult","outfitId":"outfit_m_1","hairId":"hair_m_1","weaponId":"weapon_default"}}'::jsonb
WHERE profiles IS NULL OR jsonb_typeof(profiles) <> 'object';

ALTER TABLE public.players
  ALTER COLUMN coins SET DEFAULT 0,
  ALTER COLUMN coins SET NOT NULL,
  ALTER COLUMN unlocked_items SET DEFAULT '["base_m_adult","base_f_adult","hair_m_1","hair_f_1","outfit_m_1","outfit_f_1","weapon_default"]'::jsonb,
  ALTER COLUMN unlocked_items SET NOT NULL,
  ALTER COLUMN profiles SET DEFAULT '{"profile1":{"gender":"male","baseId":"base_m_adult","outfitId":"outfit_m_1","hairId":"hair_m_1","weaponId":"weapon_default"}}'::jsonb,
  ALTER COLUMN profiles SET NOT NULL;

CREATE TABLE IF NOT EXISTS public.coin_run_claims (
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  run_id text NOT NULL,
  amount integer NOT NULL CHECK (amount >= 0 AND amount <= 250),
  elapsed_seconds integer NOT NULL CHECK (elapsed_seconds >= 0),
  kills integer NOT NULL CHECK (kills >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, run_id)
);
CREATE INDEX IF NOT EXISTS coin_run_claims_created_at_idx ON public.coin_run_claims (created_at DESC);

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
BEGIN
  IF p_run_id IS NULL OR length(p_run_id) < 20 OR length(p_run_id) > 80
     OR p_claimed_coins IS NULL OR p_claimed_coins < 0 OR p_claimed_coins > 250
     OR p_elapsed_seconds IS NULL OR p_elapsed_seconds < 0 OR p_elapsed_seconds > 21600
     OR p_kills IS NULL OR p_kills < 0 OR p_kills > 50000 THEN
    RAISE EXCEPTION 'invalid_claim_payload' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO player_row FROM public.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found' USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO prior_claim FROM public.coin_run_claims
  WHERE player_id = p_player_id AND run_id = p_run_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', true, 'idempotent', true, 'applied', 0,
      'coins', player_row.coins, 'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
    );
  END IF;

  -- Limite simples proporcional à duração e aos abates, com teto para uma run.
  max_allowed := LEAST(250, FLOOR(p_elapsed_seconds / 30.0)::integer + FLOOR(p_kills * 0.75)::integer);
  IF p_claimed_coins > max_allowed THEN
    RAISE EXCEPTION 'claim_exceeds_run_limit' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.coin_run_claims (player_id, run_id, amount, elapsed_seconds, kills)
  VALUES (p_player_id, p_run_id, p_claimed_coins, p_elapsed_seconds, p_kills);

  UPDATE public.players
  SET coins = coins + p_claimed_coins
  WHERE id = p_player_id
  RETURNING * INTO player_row;

  RETURN jsonb_build_object(
    'ok', true, 'idempotent', false, 'applied', p_claimed_coins,
    'coins', player_row.coins, 'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.buy_store_item(
  p_player_id uuid,
  p_item_id text,
  p_price integer
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  player_row public.players%ROWTYPE;
  items jsonb;
BEGIN
  IF p_item_id IS NULL OR length(p_item_id) < 1 OR length(p_item_id) > 80
     OR p_price IS NULL OR p_price < 0 OR p_price > 100000 THEN
    RAISE EXCEPTION 'invalid_purchase_payload' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO player_row FROM public.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found' USING ERRCODE = 'P0002'; END IF;
  items := COALESCE(player_row.unlocked_items, '[]'::jsonb);

  IF items @> jsonb_build_array(p_item_id) THEN
    RETURN jsonb_build_object(
      'ok', true, 'status', 'already_owned', 'coins', player_row.coins,
      'unlocked_items', items, 'profiles', player_row.profiles
    );
  END IF;
  IF player_row.coins < p_price THEN
    RETURN jsonb_build_object(
      'ok', false, 'status', 'insufficient_coins', 'coins', player_row.coins,
      'unlocked_items', items, 'profiles', player_row.profiles
    );
  END IF;

  UPDATE public.players
  SET coins = coins - p_price,
      unlocked_items = COALESCE(unlocked_items, '[]'::jsonb) || jsonb_build_array(p_item_id)
  WHERE id = p_player_id
  RETURNING * INTO player_row;

  RETURN jsonb_build_object(
    'ok', true, 'status', 'purchased', 'coins', player_row.coins,
    'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_run_coins(uuid, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.buy_store_item(uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_run_coins(uuid, text, integer, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.buy_store_item(uuid, text, integer) TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.players TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coin_run_claims TO service_role;

NOTIFY pgrst, 'reload schema';

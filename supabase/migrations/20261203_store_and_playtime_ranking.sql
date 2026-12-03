-- Grocery Store aberta a todos os jogadores autenticados + tempo total jogado.
-- O BETA permanece apenas no Profile 1 (editor/equipar), como antes.

-- 1) Tempo total jogado acumulado (somente tempo ativo de PLAYING, enviado pelo backend).
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS total_playtime_seconds integer NOT NULL DEFAULT 0;

UPDATE public.players SET total_playtime_seconds = 0 WHERE total_playtime_seconds IS NULL OR total_playtime_seconds < 0;

CREATE INDEX IF NOT EXISTS players_total_playtime_idx
  ON public.players (total_playtime_seconds DESC);

-- 2) Catálogo canônico da loja: o preço deixa de ser confiado ao cliente.
CREATE TABLE IF NOT EXISTS public.store_items (
  id text PRIMARY KEY,
  price integer NOT NULL CHECK (price >= 0 AND price <= 100000)
);

INSERT INTO public.store_items (id, price) VALUES
  ('outfit_default', 0),
  ('outfit_goku', 700),
  ('outfit_shinigami', 750),
  ('outfit_cyber', 650),
  ('hair_default', 0),
  ('hair_goku', 160),
  ('hair_ichigo', 180),
  ('hair_visor', 220),
  ('insulina', 0),
  ('cigarros_noia', 640),
  ('sentada', 480),
  ('arremesso_aleatorio', 540),
  ('muito_na_pouca', 600),
  ('console_log', 680)
ON CONFLICT (id) DO UPDATE SET price = EXCLUDED.price;

REVOKE ALL ON TABLE public.store_items FROM PUBLIC, anon, authenticated;

-- 3) Compra aberta a qualquer jogador autenticado: valida item, preço, posse e saldo.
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
  catalog_price integer;
BEGIN
  IF p_item_id IS NULL OR length(p_item_id) < 1 OR length(p_item_id) > 80 THEN
    RAISE EXCEPTION 'invalid_purchase_payload' USING ERRCODE = '22023';
  END IF;

  -- Chamadas diretas com JWT só podem comprar para o próprio jogador.
  IF auth.role() = 'authenticated' AND (auth.uid() IS NULL OR auth.uid() <> p_player_id) THEN
    RAISE EXCEPTION 'player_mismatch' USING ERRCODE = '42501';
  END IF;

  SELECT price INTO catalog_price FROM public.store_items WHERE id = p_item_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_item' USING ERRCODE = '22023';
  END IF;
  IF p_price IS NOT NULL AND p_price <> catalog_price THEN
    RAISE EXCEPTION 'invalid_price' USING ERRCODE = '22023';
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
  IF player_row.coins < catalog_price THEN
    RETURN jsonb_build_object(
      'ok', false, 'status', 'insufficient_coins', 'coins', player_row.coins,
      'unlocked_items', items, 'profiles', player_row.profiles
    );
  END IF;

  UPDATE public.players
  SET coins = coins - catalog_price,
      unlocked_items = COALESCE(unlocked_items, '[]'::jsonb) || jsonb_build_array(p_item_id)
  WHERE id = p_player_id
  RETURNING * INTO player_row;

  RETURN jsonb_build_object(
    'ok', true, 'status', 'purchased', 'coins', player_row.coins,
    'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
  );
END;
$$;

-- 4) claim_run_coins soma o tempo ativo da run na mesma transação e de forma idempotente
--    (a PK (player_id, run_id) de coin_run_claims garante uma única soma por run).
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
      'coins', starting_coins, 'total_playtime_seconds', player_row.total_playtime_seconds,
      'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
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

  -- Tempo ativo já validado pelo backend (elapsedSeconds <= tempo real da run + 5 s),
  -- com teto por run para impedir inflação absurda.
  UPDATE public.players
  SET coins = starting_coins + p_claimed_coins,
      total_playtime_seconds = total_playtime_seconds + LEAST(p_elapsed_seconds, 21600)
  WHERE id = p_player_id
  RETURNING * INTO player_row;

  RETURN jsonb_build_object(
    'ok', true, 'idempotent', false, 'applied', p_claimed_coins,
    'coins', player_row.coins, 'total_playtime_seconds', player_row.total_playtime_seconds,
    'unlocked_items', player_row.unlocked_items, 'profiles', player_row.profiles
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_run_coins(uuid, text, integer, integer, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.buy_store_item(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_run_coins(uuid, text, integer, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.buy_store_item(uuid, text, integer) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

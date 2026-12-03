-- Profile 1: garante o JSONB antes de alterar defaults e normaliza a arma principal.
-- Idempotente para instalações que já aplicaram as migrations anteriores.
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS profiles jsonb;

ALTER TABLE public.players
  ALTER COLUMN profiles SET DEFAULT '{"profile1":{"bodyType":"adult_m","outfitId":"outfit_default","hairId":"hair_default","weaponId":"insulina"}}'::jsonb;

UPDATE public.players
SET profiles = jsonb_build_object(
  'profile1', jsonb_build_object(
    'bodyType', COALESCE(profiles->'profile1'->>'bodyType', 'adult_m'),
    'outfitId', COALESCE(profiles->'profile1'->>'outfitId', 'outfit_default'),
    'hairId', COALESCE(profiles->'profile1'->>'hairId', 'hair_default'),
    'weaponId', CASE
      WHEN profiles->'profile1'->>'weaponId' IN ('insulina', 'cigarros_noia', 'sentada', 'arremesso_aleatorio', 'muito_na_pouca', 'console_log')
        THEN profiles->'profile1'->>'weaponId'
      ELSE 'insulina'
    END
  )
)
WHERE profiles IS NULL OR jsonb_typeof(profiles) <> 'object' OR profiles->'profile1' IS NULL;

UPDATE public.players
SET unlocked_items = COALESCE(unlocked_items, '[]'::jsonb) || '["insulina"]'::jsonb
WHERE unlocked_items IS NULL OR NOT (unlocked_items @> '["insulina"]'::jsonb);

ALTER TABLE public.players ALTER COLUMN profiles SET NOT NULL;
NOTIFY pgrst, 'reload schema';

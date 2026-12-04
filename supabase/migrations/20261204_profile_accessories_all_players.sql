-- Profile 1 mantém os sprites 128x256 em duas camadas e adiciona um slot cosmético independente.
-- O catálogo de acessórios é gratuito e fica disponível a todos; nenhuma RPC/RLS é ampliada.
ALTER TABLE public.players
  ALTER COLUMN profiles SET DEFAULT '{"profile1":{"bodyType":"adult_m","outfitId":"outfit_default","hairId":"hair_default","accessoryId":"accessory_none","weaponId":"insulina"}}'::jsonb;

UPDATE public.players
SET profiles = jsonb_set(
  CASE WHEN jsonb_typeof(profiles) = 'object' THEN profiles ELSE '{}'::jsonb END,
  '{profile1}',
  (CASE WHEN jsonb_typeof(profiles->'profile1') = 'object' THEN profiles->'profile1' ELSE '{}'::jsonb END)
    || jsonb_build_object('accessoryId', COALESCE(profiles->'profile1'->>'accessoryId', 'accessory_none')),
  true
)
WHERE profiles IS NULL
   OR jsonb_typeof(profiles) <> 'object'
   OR jsonb_typeof(profiles->'profile1') <> 'object'
   OR profiles->'profile1'->>'accessoryId' IS NULL;

NOTIFY pgrst, 'reload schema';

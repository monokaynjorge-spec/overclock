-- Modo BETA exclusivo: o backend inicializa JorgeKayaki com 500 apenas quando coins é NULL.
alter table public.players alter column coins drop not null;
alter table public.players alter column coins drop default;
alter table public.players alter column unlocked_items set default '["outfit_default","hair_default"]'::jsonb;
alter table public.players alter column profiles set default '{"profile1":{"bodyType":"adult_m","outfitId":"outfit_default","hairId":"hair_default","weaponId":"weapon_default"}}'::jsonb;

-- Não altera saldos existentes. Apenas garante que o reload do PostgREST conhece o esquema.
notify pgrst, 'reload schema';

-- Autenticação própria do Overclock e vínculo blindado do ranking.
create extension if not exists pgcrypto;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  username_lower text unique not null,
  password_hash text not null,
  created_at timestamptz default now()
);

alter table public.rankings
  add column if not exists player_id uuid;

create index if not exists rankings_player_patch_idx
  on public.rankings (player_id, patch);

-- O backend usa a service role e valida o token; RLS continua podendo ser
-- habilitado conforme a política do projeto sem expor password_hash ao cliente.

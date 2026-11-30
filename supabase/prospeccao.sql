-- Prospecção (2026-11-26): listas de negócios tiradas do Google Maps pelo kit
-- google-maps-scraper (CSV importado na tela Prospecção). Cada importação é um lote.
-- O texto vem de terceiros (ficha do Google, site): o app mostra sempre como texto puro.

create table if not exists public.prospect_batches (
  id text primary key,
  name text not null,
  file_name text not null default '',
  source text not null default 'Google Maps (kit)',
  total integer not null default 0,
  new_count integer not null default 0,
  updated_count integer not null default 0,
  created_by text check (created_by in ('leo', 'fab', 'bea', 'fran')),
  created_at timestamptz not null default now()
);

create table if not exists public.prospects (
  id text primary key,
  batch_id text references public.prospect_batches(id) on delete set null,
  -- place_id quando vier; senão telefone (só dígitos); senão nome + endereço normalizados.
  dedupe_key text not null unique,
  title text not null default '',
  phone text not null default '',
  emails text not null default '',
  website text not null default '',
  category text not null default '',
  address text not null default '',
  review_rating numeric,
  review_count integer,
  instagram text not null default '',
  facebook text not null default '',
  linkedin text not null default '',
  tiktok text not null default '',
  youtube text not null default '',
  x text not null default '',
  fb_pixel text not null default '',
  google_ads_tag text not null default '',
  analytics text not null default '',
  bing_ads text not null default '',
  linkedin_insight text not null default '',
  tiktok_pixel text not null default '',
  cms text not null default '',
  mobile_friendly text not null default '',
  intent_score numeric,
  place_id text not null default '',
  link text not null default '',
  status text not null default 'novo' check (status in ('novo', 'escolhido', 'contatado', 'descartado', 'convertido')),
  discard_reason text,
  lead_id text references public.leads(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists prospects_batch_idx on public.prospects (batch_id);
create index if not exists prospects_lead_idx on public.prospects (lead_id);

do $$
declare t text;
begin
  foreach t in array array['prospect_batches', 'prospects'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists equipe_lumora on public.%I', t);
    execute format('create policy equipe_lumora on public.%I for all to authenticated using ((select private.is_team_member())) with check ((select private.is_team_member()))', t);
  end loop;
end $$;

alter publication supabase_realtime add table public.prospect_batches, public.prospects;

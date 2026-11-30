-- Controle de horas (2026-11-25, ideia da Bea): cada registro é um bloco de tempo de uma pessoa num dia.
-- Origem: "tarefa" (janelinha ao concluir), "manual" (lançamento na aba Horas) ou "cronometro".
-- Toda a equipe vê os registros de todos (painel Equipe); cada pessoa só cria, edita e apaga os seus.
create table if not exists public.time_entries (
  id text primary key,
  person text not null check (person in ('leo', 'fab', 'bea', 'fran')),
  day date not null default current_date,
  minutes integer not null check (minutes > 0 and minutes <= 1440),
  description text not null default '',
  category text not null default 'operacional'
    check (category in ('reuniao', 'comercial', 'criacao', 'operacional', 'estrategia')),
  source text not null default 'manual' check (source in ('manual', 'tarefa', 'cronometro')),
  task_id text references public.tasks(id) on delete set null,
  ref_type text check (ref_type in ('lead', 'client', 'project')),
  ref_id text,
  created_at timestamptz not null default now()
);
create index if not exists time_entries_person_day_idx on public.time_entries (person, day);
create index if not exists time_entries_task_idx on public.time_entries (task_id);

alter table public.time_entries enable row level security;
drop policy if exists equipe_le on public.time_entries;
drop policy if exists proprio_cria on public.time_entries;
drop policy if exists proprio_edita on public.time_entries;
drop policy if exists proprio_apaga on public.time_entries;
create policy equipe_le on public.time_entries for select to authenticated
  using ((select private.is_team_member()));
create policy proprio_cria on public.time_entries for insert to authenticated
  with check (person = (select private.current_person()));
create policy proprio_edita on public.time_entries for update to authenticated
  using (person = (select private.current_person())) with check (person = (select private.current_person()));
create policy proprio_apaga on public.time_entries for delete to authenticated
  using (person = (select private.current_person()));

alter publication supabase_realtime add table public.time_entries;

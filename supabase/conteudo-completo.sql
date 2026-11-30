-- Conteúdo mais completo (pedido da Bea, 2026-11-25).
-- De quem é o post (frente ou cliente), tipo, objetivo, data de publicação,
-- legenda, CTA, hashtags, referências e etiquetas livres.
alter table posts
  add column if not exists client_id text references clients(id) on delete set null,
  add column if not exists content_type text not null default '',
  add column if not exists goal text not null default '',
  add column if not exists publish_date date,
  add column if not exists publish_time text,
  add column if not exists caption text not null default '',
  add column if not exists cta text not null default '',
  add column if not exists hashtags text not null default '',
  add column if not exists refs text not null default '',
  add column if not exists tags text[] not null default '{}';

create index if not exists posts_client_id_idx on posts (client_id);

-- Banco de conteúdos (pedido da Bea, 2026-11-25): post guardado fora do calendário,
-- visível em qualquer ciclo, para reaproveitar depois.
alter table posts add column if not exists banked boolean not null default false;

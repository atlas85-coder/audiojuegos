-- Reseñas con calificación para las páginas de juego (hoy solo 'cosechador').
-- Ejecutar este archivo en el editor SQL de Supabase.
--
-- MODERACIÓN: para ocultar una reseña basta con poner visible = false desde el
-- panel de Supabase (Table Editor -> tabla public.resenas -> columna visible).
-- Las reseñas ocultas desaparecen de la lista y del resumen sin borrar nada,
-- porque tanto la política de lectura como la vista resumen filtran por visible.

create table if not exists public.resenas (
  id uuid primary key default gen_random_uuid(),
  juego text not null default 'cosechador' check (juego = 'cosechador'),
  estrellas smallint not null check (estrellas between 1 and 5),
  nombre text check (nombre is null or char_length(nombre) <= 40),
  comentario text check (comentario is null or char_length(comentario) <= 1000),
  idioma text check (idioma in ('es','en','fr','pt')),
  dispositivo uuid not null,
  visible boolean not null default true,
  creada timestamptz not null default now(),
  unique (juego, dispositivo)
);
alter table public.resenas enable row level security;
revoke all on public.resenas from anon, authenticated;
grant select (id, juego, estrellas, nombre, comentario, idioma, creada, visible) on public.resenas to anon, authenticated;
grant insert (juego, estrellas, nombre, comentario, idioma, dispositivo) on public.resenas to anon, authenticated;
drop policy if exists resenas_leer on public.resenas;
create policy resenas_leer on public.resenas for select to anon, authenticated using (visible);
drop policy if exists resenas_crear on public.resenas;
create policy resenas_crear on public.resenas for insert to anon, authenticated with check (visible);
create or replace view public.resenas_resumen with (security_invoker = true) as
  select juego, round(avg(estrellas)::numeric, 1) as promedio, count(*)::int as total
  from public.resenas where visible group by juego;
grant select on public.resenas_resumen to anon, authenticated;

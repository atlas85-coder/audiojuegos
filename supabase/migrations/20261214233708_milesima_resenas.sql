-- Reseñas de Milésima en el proyecto Supabase atlas-software.
-- Equivalente a cosechador_resenas / cosechador_resenas_publicas.
-- Ejecutar una sola vez en el editor SQL de Supabase.

create table if not exists public.milesima_resenas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null unique default auth.uid()
    references auth.users (id) on delete cascade,
  puntuacion integer not null check (puntuacion between 1 and 5),
  comentario text not null check (char_length(comentario) between 10 and 1200),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

alter table public.milesima_resenas enable row level security;

-- Cada cuenta solo ve, crea, cambia y borra su propia reseña.
drop policy if exists "milesima_resenas_select_propia" on public.milesima_resenas;
create policy "milesima_resenas_select_propia"
  on public.milesima_resenas for select
  to authenticated
  using (usuario_id = auth.uid());

drop policy if exists "milesima_resenas_insert_propia" on public.milesima_resenas;
create policy "milesima_resenas_insert_propia"
  on public.milesima_resenas for insert
  to authenticated
  with check (
    usuario_id = auth.uid()
    and coalesce(auth.jwt() -> 'user_metadata' ->> 'nombre_usuario', '') <> ''
  );

drop policy if exists "milesima_resenas_update_propia" on public.milesima_resenas;
create policy "milesima_resenas_update_propia"
  on public.milesima_resenas for update
  to authenticated
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());

drop policy if exists "milesima_resenas_delete_propia" on public.milesima_resenas;
create policy "milesima_resenas_delete_propia"
  on public.milesima_resenas for delete
  to authenticated
  using (usuario_id = auth.uid());

-- actualizado_en se mueve solo al editar.
create or replace function public.milesima_resenas_tocar()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en = now();
  return new;
end;
$$;

drop trigger if exists milesima_resenas_tocar on public.milesima_resenas;
create trigger milesima_resenas_tocar
  before update on public.milesima_resenas
  for each row execute function public.milesima_resenas_tocar();

-- Vista pública: nombre de usuario, puntuación y comentario, sin correos.
create or replace view public.milesima_resenas_publicas as
select
  r.id,
  coalesce(u.raw_user_meta_data ->> 'nombre_usuario', 'Jugador') as nombre_usuario,
  r.puntuacion,
  r.comentario,
  r.creado_en,
  r.actualizado_en
from public.milesima_resenas r
join auth.users u on u.id = r.usuario_id;

grant select on public.milesima_resenas_publicas to anon, authenticated;

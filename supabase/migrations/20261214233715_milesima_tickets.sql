-- Reportes de errores de Milésima en el proyecto Supabase atlas-software.
-- Equivalente a cosechador_tickets / cosechador_ticket_respuestas.
-- Ejecutar una sola vez en el editor SQL de Supabase
-- (Dashboard -> SQL Editor -> New query -> pegar -> Run).

-- ---------- Reportes (tickets) ----------
create table if not exists public.milesima_tickets (
  id bigint generated always as identity primary key,
  usuario_id uuid not null,
  nombre_usuario text not null,
  titulo text not null,
  descripcion text not null,
  version_juego text not null default '',
  estado text not null default 'abierto',
  creado_en timestamptz not null default now()
);

alter table public.milesima_tickets enable row level security;

-- Insertar solo el propio jugador autenticado.
drop policy if exists "milesima_tickets insertar propio" on public.milesima_tickets;
create policy "milesima_tickets insertar propio"
  on public.milesima_tickets for insert
  to authenticated
  with check (auth.uid() = usuario_id);

-- Leer solo los propios reportes ("Mis reportes").
drop policy if exists "milesima_tickets leer propios" on public.milesima_tickets;
create policy "milesima_tickets leer propios"
  on public.milesima_tickets for select
  to authenticated
  using (auth.uid() = usuario_id);

-- ---------- Respuestas a los reportes ----------
create table if not exists public.milesima_ticket_respuestas (
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.milesima_tickets (id) on delete cascade,
  usuario_id uuid not null,
  nombre_usuario text not null,
  texto text not null,
  creado_en timestamptz not null default now()
);

create index if not exists milesima_ticket_respuestas_ticket_idx
  on public.milesima_ticket_respuestas (ticket_id, creado_en);

alter table public.milesima_ticket_respuestas enable row level security;

-- Leer las respuestas de mis reportes (incluye las del administrador).
drop policy if exists "milesima_ticket_respuestas leer propias" on public.milesima_ticket_respuestas;
create policy "milesima_ticket_respuestas leer propias"
  on public.milesima_ticket_respuestas for select
  to authenticated
  using (
    exists (
      select 1 from public.milesima_tickets
      where milesima_tickets.id = milesima_ticket_respuestas.ticket_id
        and milesima_tickets.usuario_id = auth.uid()
    )
  );

-- Responder solo en mis reportes.
drop policy if exists "milesima_ticket_respuestas insertar propias" on public.milesima_ticket_respuestas;
create policy "milesima_ticket_respuestas insertar propias"
  on public.milesima_ticket_respuestas for insert
  to authenticated
  with check (
    auth.uid() = usuario_id
    and exists (
      select 1 from public.milesima_tickets
      where milesima_tickets.id = milesima_ticket_respuestas.ticket_id
        and milesima_tickets.usuario_id = auth.uid()
    )
  );

-- Secure administrator access to the game's support tickets.
-- The allowlist is deliberately kept out of the exposed PostgREST schemas.
CREATE SCHEMA IF NOT EXISTS support_private;
REVOKE ALL ON SCHEMA support_private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS support_private.ticket_admin_allowlist (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ticket_admin_allowlist_email_normalized
    CHECK (email = lower(btrim(email)))
);
ALTER TABLE support_private.ticket_admin_allowlist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE support_private.ticket_admin_allowlist FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_cosechador_ticket_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM support_private.ticket_admin_allowlist AS admins
    WHERE admins.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
REVOKE ALL ON FUNCTION public.is_cosechador_ticket_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_cosechador_ticket_admin() TO authenticated;

DROP POLICY IF EXISTS cosechador_admin_read_tickets ON public.tickets;
CREATE POLICY cosechador_admin_read_tickets
  ON public.tickets FOR SELECT TO authenticated
  USING (public.is_cosechador_ticket_admin());

DROP POLICY IF EXISTS cosechador_admin_update_ticket_status ON public.tickets;
CREATE POLICY cosechador_admin_update_ticket_status
  ON public.tickets FOR UPDATE TO authenticated
  USING (public.is_cosechador_ticket_admin())
  WITH CHECK (public.is_cosechador_ticket_admin());
REVOKE UPDATE ON TABLE public.tickets FROM anon, authenticated;
GRANT UPDATE (estado) ON TABLE public.tickets TO authenticated;

DROP POLICY IF EXISTS cosechador_admin_read_replies ON public.ticket_respuestas;
CREATE POLICY cosechador_admin_read_replies
  ON public.ticket_respuestas FOR SELECT TO authenticated
  USING (public.is_cosechador_ticket_admin());

DROP POLICY IF EXISTS cosechador_admin_insert_reply ON public.ticket_respuestas;
CREATE POLICY cosechador_admin_insert_reply
  ON public.ticket_respuestas FOR INSERT TO authenticated
  WITH CHECK (
    public.is_cosechador_ticket_admin()
    AND usuario_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.tickets AS t WHERE t.id = ticket_id
    )
  );

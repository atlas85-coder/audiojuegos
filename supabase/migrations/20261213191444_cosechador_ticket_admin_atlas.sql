-- Grant the shared Atlas Software administrators access to Cosechador tickets
-- after moving the game to the central Supabase project.
DROP POLICY IF EXISTS atlas_admin_read_cosechador_tickets
  ON public.cosechador_tickets;
CREATE POLICY atlas_admin_read_cosechador_tickets
  ON public.cosechador_tickets FOR SELECT TO authenticated
  USING (public.is_atlas_ticket_admin());

DROP POLICY IF EXISTS atlas_admin_update_cosechador_ticket_status
  ON public.cosechador_tickets;
CREATE POLICY atlas_admin_update_cosechador_ticket_status
  ON public.cosechador_tickets FOR UPDATE TO authenticated
  USING (public.is_atlas_ticket_admin())
  WITH CHECK (public.is_atlas_ticket_admin());
REVOKE UPDATE ON TABLE public.cosechador_tickets FROM anon, authenticated;
GRANT UPDATE (estado) ON TABLE public.cosechador_tickets TO authenticated;

DROP POLICY IF EXISTS atlas_admin_read_cosechador_ticket_replies
  ON public.cosechador_ticket_respuestas;
CREATE POLICY atlas_admin_read_cosechador_ticket_replies
  ON public.cosechador_ticket_respuestas FOR SELECT TO authenticated
  USING (public.is_atlas_ticket_admin());

DROP POLICY IF EXISTS atlas_admin_insert_cosechador_ticket_reply
  ON public.cosechador_ticket_respuestas;
CREATE POLICY atlas_admin_insert_cosechador_ticket_reply
  ON public.cosechador_ticket_respuestas FOR INSERT TO authenticated
  WITH CHECK (
    public.is_atlas_ticket_admin()
    AND usuario_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.cosechador_tickets AS ticket
      WHERE ticket.id = ticket_id
    )
  );

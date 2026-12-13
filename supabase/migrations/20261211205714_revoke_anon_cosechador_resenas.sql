-- La lectura pública se hace únicamente mediante la vista que omite usuario_id.
REVOKE ALL ON TABLE public.cosechador_resenas FROM PUBLIC, anon;

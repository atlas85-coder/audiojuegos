-- Reseñas públicas de Cosechador de Héroes; solo cuentas autenticadas pueden escribir.
CREATE TABLE public.cosechador_resenas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL UNIQUE,
  nombre_usuario text NOT NULL,
  puntuacion smallint NOT NULL CHECK (puntuacion BETWEEN 1 AND 5),
  comentario text NOT NULL CHECK (
    char_length(btrim(comentario)) BETWEEN 10 AND 1200
  ),
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cosechador_resenas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cosechador_resenas FROM PUBLIC, anon;

CREATE POLICY cosechador_resenas_autor_lee_su_resena
  ON public.cosechador_resenas FOR SELECT TO authenticated
  USING (auth.uid() = usuario_id);

CREATE POLICY cosechador_resenas_autor_inserta
  ON public.cosechador_resenas FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY cosechador_resenas_autor_actualiza
  ON public.cosechador_resenas FOR UPDATE TO authenticated
  USING (auth.uid() = usuario_id)
  WITH CHECK (auth.uid() = usuario_id);

CREATE POLICY cosechador_resenas_autor_elimina
  ON public.cosechador_resenas FOR DELETE TO authenticated
  USING (auth.uid() = usuario_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cosechador_resenas TO authenticated;

-- La identidad y el nombre se toman de la sesión y de las reservas existentes;
-- el navegador nunca puede publicar una reseña como otra persona.
CREATE OR REPLACE FUNCTION public.preparar_cosechador_resena()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_nombre_usuario text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Inicia sesión para publicar una reseña.' USING ERRCODE = '28000';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.usuario_id <> v_user_id THEN
      RAISE EXCEPTION 'Solo puedes editar tu propia reseña.' USING ERRCODE = '42501';
    END IF;
    NEW.id := OLD.id;
    NEW.usuario_id := OLD.usuario_id;
    NEW.creado_en := OLD.creado_en;
  ELSE
    NEW.usuario_id := v_user_id;
    NEW.creado_en := now();
  END IF;

  SELECT r.nombre_usuario INTO v_nombre_usuario
  FROM public.nombre_usuario_reservas AS r
  WHERE r.auth_user_id = v_user_id
  ORDER BY r.nombre_normalizado
  LIMIT 1;

  IF v_nombre_usuario IS NULL THEN
    RAISE EXCEPTION 'Completa primero tu nombre de usuario en Mi cuenta.' USING ERRCODE = '23514';
  END IF;

  NEW.nombre_usuario := v_nombre_usuario;
  NEW.actualizado_en := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.preparar_cosechador_resena() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER cosechador_resenas_preparar
  BEFORE INSERT OR UPDATE ON public.cosechador_resenas
  FOR EACH ROW EXECUTE FUNCTION public.preparar_cosechador_resena();

-- Vista pública que omite el UUID privado de la cuenta.
CREATE VIEW public.cosechador_resenas_publicas
  WITH (security_barrier = true)
AS
SELECT id, nombre_usuario, puntuacion, comentario, creado_en, actualizado_en
FROM public.cosechador_resenas;

GRANT SELECT ON public.cosechador_resenas_publicas TO anon, authenticated;

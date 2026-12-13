-- Reserva atómica de nombres públicos. El nombre que consumen los juegos
-- sigue estando en auth.users.raw_user_meta_data.nombre_usuario; esta tabla
-- solamente impide que dos cuentas de la web reclamen el mismo nombre.
CREATE TABLE public.nombre_usuario_reservas (
  nombre_normalizado text PRIMARY KEY,
  nombre_usuario text NOT NULL,
  auth_user_id uuid NOT NULL,
  CONSTRAINT nombre_usuario_reservas_formato CHECK (
    char_length(nombre_usuario) BETWEEN 3 AND 24
    AND nombre_usuario ~ '^[[:alnum:]_-]{3,24}$'
    AND nombre_normalizado = lower(btrim(nombre_usuario))
  )
);

CREATE INDEX nombre_usuario_reservas_auth_user_id_idx
  ON public.nombre_usuario_reservas (auth_user_id);

ALTER TABLE public.nombre_usuario_reservas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.nombre_usuario_reservas FROM anon, authenticated;

-- Trae los nombres ya existentes antes de habilitar las altas/cambios únicos.
INSERT INTO public.nombre_usuario_reservas (nombre_normalizado, nombre_usuario, auth_user_id)
SELECT lower(btrim(raw_user_meta_data ->> 'nombre_usuario')),
       btrim(raw_user_meta_data ->> 'nombre_usuario'),
       id
FROM auth.users
WHERE nullif(btrim(raw_user_meta_data ->> 'nombre_usuario'), '') IS NOT NULL;

CREATE OR REPLACE FUNCTION public.reservar_nombre_usuario(p_nombre_usuario text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_nombre text := btrim(p_nombre_usuario);
  v_normalizado text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión para reservar un nombre.' USING ERRCODE = '28000';
  END IF;

  IF v_nombre IS NULL OR char_length(v_nombre) NOT BETWEEN 3 AND 24
     OR v_nombre !~ '^[[:alnum:]_-]{3,24}$' THEN
    RAISE EXCEPTION 'El nombre de usuario no tiene un formato válido.' USING ERRCODE = '22023';
  END IF;

  v_normalizado := lower(v_nombre);
  INSERT INTO public.nombre_usuario_reservas (nombre_normalizado, nombre_usuario, auth_user_id)
  VALUES (v_normalizado, v_nombre, v_user_id)
  ON CONFLICT (nombre_normalizado) DO UPDATE
    SET nombre_usuario = EXCLUDED.nombre_usuario
    WHERE public.nombre_usuario_reservas.auth_user_id = v_user_id;

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.liberar_nombre_usuario(p_nombre_usuario text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión para liberar un nombre.' USING ERRCODE = '28000';
  END IF;

  DELETE FROM public.nombre_usuario_reservas
  WHERE auth_user_id = auth.uid()
    AND nombre_normalizado = lower(btrim(p_nombre_usuario));
END;
$$;

CREATE OR REPLACE FUNCTION public.limpiar_nombres_usuario(p_nombre_usuario text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_normalizado text := lower(btrim(p_nombre_usuario));
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión para limpiar nombres.' USING ERRCODE = '28000';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.nombre_usuario_reservas
    WHERE auth_user_id = v_user_id AND nombre_normalizado = v_normalizado
  ) THEN
    RAISE EXCEPTION 'La cuenta no tiene reservada ese nombre.' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.nombre_usuario_reservas
  WHERE auth_user_id = v_user_id AND nombre_normalizado <> v_normalizado;
END;
$$;

REVOKE ALL ON FUNCTION public.reservar_nombre_usuario(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.liberar_nombre_usuario(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.limpiar_nombres_usuario(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reservar_nombre_usuario(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.liberar_nombre_usuario(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.limpiar_nombres_usuario(text) TO authenticated;

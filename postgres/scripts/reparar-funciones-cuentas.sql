
CREATE OR REPLACE FUNCTION biblioteca.listar_cuentas_bibliotecario()
RETURNS TABLE (
    id_cuenta integer,
    usuario varchar(40),
    perfil varchar(15),
    id_usuario integer,
    activa boolean,
    documento varchar(20),
    nombres varchar(80),
    apellidos varchar(80),
    correo varchar(120),
    telefono varchar(20)
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
    SELECT c.id_cuenta, c.usuario, c.perfil, c.id_usuario, c.activa,
           u.documento, u.nombres, u.apellidos, u.correo, u.telefono
    FROM biblioteca.cuenta c
    JOIN biblioteca.usuarios u ON u.id_usuario = c.id_usuario
    WHERE c.perfil = 'bibliotecario'
      AND u.rol = 'bibliotecario'
    ORDER BY c.usuario;
$$;

CREATE OR REPLACE FUNCTION biblioteca.editar_cuenta_bibliotecario(
    p_id_cuenta integer,
    p_usuario varchar(40),
    p_hash varchar(60),
    p_documento varchar(20),
    p_nombres varchar(80),
    p_apellidos varchar(80),
    p_correo varchar(120),
    p_telefono varchar(20)
)
RETURNS TABLE (
    id_cuenta integer,
    usuario varchar(40),
    perfil varchar(15),
    id_usuario integer,
    activa boolean,
    documento varchar(20),
    nombres varchar(80),
    apellidos varchar(80),
    correo varchar(120),
    telefono varchar(20)
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, biblioteca, pg_temp
AS $$
DECLARE
    v_id_usuario integer;
    v_activa boolean;
BEGIN
    IF session_user <> 'bib_administrador' THEN
        RAISE EXCEPTION 'Solo bib_administrador puede editar cuentas'
            USING ERRCODE = '42501';
    END IF;

    SELECT c.id_usuario, c.activa
      INTO v_id_usuario, v_activa
      FROM biblioteca.cuenta c
     WHERE c.id_cuenta = p_id_cuenta
       AND c.perfil = 'bibliotecario';

    IF v_id_usuario IS NULL THEN
        RETURN;
    END IF;

    UPDATE biblioteca.cuenta c
       SET usuario = p_usuario,
           hash = COALESCE(p_hash, c.hash)
     WHERE c.id_cuenta = p_id_cuenta
       AND c.perfil = 'bibliotecario';

    UPDATE biblioteca.usuarios u
       SET documento = p_documento,
           nombres = p_nombres,
           apellidos = p_apellidos,
           correo = p_correo,
           telefono = p_telefono
     WHERE u.id_usuario = v_id_usuario
       AND u.rol = 'bibliotecario';

    RETURN QUERY
    SELECT c.id_cuenta, c.usuario, c.perfil, c.id_usuario, c.activa,
           u.documento, u.nombres, u.apellidos, u.correo, u.telefono
      FROM biblioteca.cuenta c
      JOIN biblioteca.usuarios u ON u.id_usuario = c.id_usuario
     WHERE c.id_cuenta = p_id_cuenta;
END;
$$;

ALTER FUNCTION biblioteca.listar_cuentas_bibliotecario() OWNER TO curso;

ALTER FUNCTION biblioteca.editar_cuenta_bibliotecario(
    integer, varchar, varchar, varchar, varchar, varchar, varchar, varchar
) OWNER TO curso;

GRANT EXECUTE ON FUNCTION biblioteca.listar_cuentas_bibliotecario(),
biblioteca.editar_cuenta_bibliotecario(
    integer, varchar, varchar, varchar, varchar, varchar, varchar, varchar
) TO bib_administrador;

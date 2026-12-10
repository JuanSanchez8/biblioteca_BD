\set ON_ERROR_STOP on

BEGIN;
SELECT set_config('s25.test_suffix', txid_current()::text, true);

-- Confirmar roles no privilegiados, sin objetos propios ni EXECUTE público.
DO $$
BEGIN
    IF (
        SELECT count(*)
        FROM pg_roles
        WHERE rolname IN (
            'bib_lector', 'bib_bibliotecario', 'bib_administrador',
            'bib_auditor', 'bib_login'
        )
    ) <> 5 THEN
        RAISE EXCEPTION 'FALLO: faltan roles de la matriz';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_roles r
        WHERE r.rolname IN (
            'bib_lector', 'bib_bibliotecario', 'bib_administrador',
            'bib_auditor', 'bib_login'
        )
          AND (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole
               OR r.rolreplication OR r.rolbypassrls)
    ) THEN
        RAISE EXCEPTION 'FALLO: un rol de la matriz tiene privilegios elevados';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_roles r ON r.oid = c.relowner
        WHERE r.rolname IN (
            'bib_lector', 'bib_bibliotecario', 'bib_administrador',
            'bib_auditor', 'bib_login'
        )
          AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
    ) OR EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_roles r ON r.oid = p.proowner
        WHERE r.rolname IN (
            'bib_lector', 'bib_bibliotecario', 'bib_administrador',
            'bib_auditor', 'bib_login'
        )
    ) THEN
        RAISE EXCEPTION 'FALLO: un rol de la matriz es propietario de objetos';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        CROSS JOIN LATERAL aclexplode(
            COALESCE(p.proacl, acldefault('f', p.proowner))
        ) a
        WHERE n.nspname = 'biblioteca'
          AND p.prokind IN ('f', 'p')
          AND a.grantee = 0
          AND a.privilege_type = 'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'FALLO: PUBLIC conserva EXECUTE en una rutina';
    END IF;

    RAISE NOTICE 'PASA: roles sin privilegios elevados ni propiedad de objetos';
    RAISE NOTICE 'PASA: ninguna rutina del esquema es ejecutable por PUBLIC';
END;
$$;

-- Los fixtures son transaccionales y el ROLLBACK final no deja datos.
DO $$
DECLARE
    v_suffix text := current_setting('s25.test_suffix');
    v_isbn varchar(13);
    v_categoria integer;
    v_autor integer;
    v_admin integer;
    v_lector integer;
    v_bibliotecario integer;
BEGIN
    v_isbn := lpad(
        (9000000000000 + txid_current() % 999999999999)::text,
        13,
        '0'
    );

    INSERT INTO biblioteca.categorias (genero)
    VALUES ('Permisos S25 ' || v_suffix)
    RETURNING id_categoria INTO v_categoria;

    INSERT INTO biblioteca.autor (nombre_autor)
    VALUES ('Prueba S25 ' || v_suffix)
    RETURNING id_autor INTO v_autor;

    INSERT INTO biblioteca.usuarios (
        documento, nombres, apellidos, correo, rol
    )
    VALUES (
        'A-' || v_suffix, 'Admin', 'Prueba',
        'admin-' || v_suffix || '@example.test', 'administrador'
    )
    RETURNING id_usuario INTO v_admin;

    INSERT INTO biblioteca.usuarios (
        documento, nombres, apellidos, correo, rol, id_administrador
    )
    VALUES (
        'L-' || v_suffix, 'Lector', 'Prueba',
        'lector-' || v_suffix || '@example.test', 'lector', v_admin
    )
    RETURNING id_usuario INTO v_lector;

    INSERT INTO biblioteca.usuarios (
        documento, nombres, apellidos, correo, rol, id_administrador
    )
    VALUES (
        'B-' || v_suffix, 'Bibliotecario', 'Prueba',
        'bibliotecario-' || v_suffix || '@example.test',
        'bibliotecario', v_admin
    )
    RETURNING id_usuario INTO v_bibliotecario;

    INSERT INTO biblioteca.libros (
        isbn, id_categoria, id_autor, titulo
    )
    VALUES (v_isbn, v_categoria, v_autor, 'Libro de prueba S25');

    INSERT INTO biblioteca.ejemplares (isbn, id_ejemplar)
    VALUES (v_isbn, 1);

    INSERT INTO biblioteca.cuenta (usuario, hash, perfil, id_usuario)
    VALUES (
        'lector-' || v_suffix,
        '$2b$10$oln5Mx5EapCZh5zPj663gelRihdpu/JZho74RG0ulGnk7kP.cYtEO',
        'lector',
        v_lector
    );

    PERFORM set_config('s25.test_admin_id', v_admin::text, true);
    PERFORM set_config('s25.test_reader_id', v_lector::text, true);
    PERFORM set_config('s25.test_librarian_id', v_bibliotecario::text, true);
END;
$$;

-- Bibliotecario: prueba DML permitido y rutinas del Hito 4.
-- registrar_prestamo dispara triggers desde una sesión bib_bibliotecario.
SET SESSION AUTHORIZATION bib_bibliotecario;
DO $$
DECLARE
    v_suffix text := current_setting('s25.test_suffix');
    v_isbn varchar(13);
    v_lector integer;
    v_bibliotecario integer;
    v_estado varchar(20);
BEGIN
    v_isbn := lpad(
        (9000000000000 + txid_current() % 999999999999)::text,
        13,
        '0'
    );
    v_lector := current_setting('s25.test_reader_id')::integer;
    v_bibliotecario := current_setting('s25.test_librarian_id')::integer;

    PERFORM count(*) FROM biblioteca.libros WHERE isbn = v_isbn;
    INSERT INTO biblioteca.categorias (genero)
    VALUES ('Nueva categoria S25 ' || v_suffix);
    INSERT INTO biblioteca.autor (nombre_autor)
    VALUES ('Nuevo autor S25 ' || v_suffix);
    INSERT INTO biblioteca.usuarios (
        documento, nombres, apellidos, correo, rol
    )
    VALUES (
        'N-' || v_suffix, 'Nuevo', 'Lector',
        'nuevo-lector-' || v_suffix || '@example.test', 'lector'
    );
    UPDATE biblioteca.libros
    SET editorial = 'Prueba permisos'
    WHERE isbn = v_isbn;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'FALLO: el bibliotecario no pudo actualizar el catálogo';
    END IF;

    CALL biblioteca.registrar_prestamo(
        v_lector, v_isbn, 1, v_bibliotecario, 14
    );
    SELECT estado INTO v_estado
    FROM biblioteca.ejemplares
    WHERE isbn = v_isbn AND id_ejemplar = 1;
    IF v_estado <> 'prestado' THEN
        RAISE EXCEPTION 'FALLO: el trigger no marcó el ejemplar como prestado';
    END IF;

    CALL biblioteca.registrar_devolucion(v_lector, v_isbn, 1);
    SELECT estado INTO v_estado
    FROM biblioteca.ejemplares
    WHERE isbn = v_isbn AND id_ejemplar = 1;
    IF v_estado <> 'disponible' THEN
        RAISE EXCEPTION 'FALLO: el trigger no liberó el ejemplar devuelto';
    END IF;

    RAISE NOTICE 'PASA: SELECT/INSERT/UPDATE de catálogo, lectores y CALL del Hito 4';

    BEGIN
        EXECUTE format(
            'INSERT INTO biblioteca.usuarios (documento, nombres, apellidos, correo, rol) VALUES (%L, %L, %L, %L, %L)',
            'X-' || v_suffix,
            'No',
            'Promover',
            'no-promover-' || v_suffix || '@example.test',
            'bibliotecario'
        );
        RAISE EXCEPTION 'FALLO: RLS permitió crear un perfil no lector';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: RLS impide crear perfiles distintos de lector (42501)';
    END;

    BEGIN
        EXECUTE 'INSERT INTO biblioteca.prestamos DEFAULT VALUES';
        RAISE EXCEPTION 'FALLO: el bibliotecario insertó un préstamo directamente';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: INSERT directo en prestamos denegado (42501)';
    END;

    BEGIN
        PERFORM hash FROM biblioteca.cuenta LIMIT 1;
        RAISE EXCEPTION 'FALLO: el bibliotecario leyó hashes';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: lectura de hash denegada (42501)';
    END;
END;
$$;
RESET SESSION AUTHORIZATION;

-- Lector: lectura del catálogo e historial a través de la API.
SET SESSION AUTHORIZATION bib_lector;
DO $$
DECLARE
    v_lector integer;
    v_total integer;
BEGIN
    v_lector := current_setting('s25.test_reader_id')::integer;

    PERFORM count(*) FROM biblioteca.libros;
    SELECT count(*) INTO v_total
    FROM biblioteca.prestamos_de(v_lector);
    IF v_total <> 1 THEN
        RAISE EXCEPTION 'FALLO: el historial del lector no devolvió su préstamo';
    END IF;
    RAISE NOTICE 'PASA: lectura del catálogo e historial';

    BEGIN
        PERFORM 1 FROM biblioteca.prestamos;
        RAISE EXCEPTION 'FALLO: el lector consultó prestamos directamente';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: SELECT directo en prestamos denegado (42501)';
    END;

    BEGIN
        PERFORM hash FROM biblioteca.cuenta LIMIT 1;
        RAISE EXCEPTION 'FALLO: el lector leyó hashes';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: lectura de hash denegada (42501)';
    END;
END;
$$;
RESET SESSION AUTHORIZATION;

-- Administrador: metadatos sin hash y gestión de cuentas de bibliotecario.
SET SESSION AUTHORIZATION bib_administrador;
DO $$
DECLARE
    v_suffix text := current_setting('s25.test_suffix');
    v_admin integer;
    v_id_cuenta integer;
    v_activa boolean;
    v_usuario varchar(40) := 'nuevo-bibliotecario-' ||
        current_setting('s25.test_suffix');
    v_hash varchar(60) :=
        '$2b$10$oln5Mx5EapCZh5zPj663gelRihdpu/JZho74RG0ulGnk7kP.cYtEO';
BEGIN
    v_admin := current_setting('s25.test_admin_id')::integer;

    PERFORM count(usuario) FROM biblioteca.cuenta;
    PERFORM 1
    FROM biblioteca.crear_cuenta_bibliotecario(
        v_usuario,
        v_hash,
        'NB-' || v_suffix,
        'Nuevo',
        'Bibliotecario',
        'nuevo-bibliotecario-' || v_suffix || '@example.test',
        NULL,
        v_admin
    );

    SELECT id_cuenta INTO v_id_cuenta
    FROM biblioteca.cuenta
    WHERE usuario = v_usuario;
    PERFORM 1
    FROM biblioteca.cambiar_estado_cuenta_bibliotecario(v_id_cuenta, false);
    SELECT activa INTO v_activa
    FROM biblioteca.cuenta
    WHERE id_cuenta = v_id_cuenta;
    IF v_activa IS DISTINCT FROM false THEN
        RAISE EXCEPTION 'FALLO: no se desactivó la cuenta de bibliotecario';
    END IF;
    RAISE NOTICE 'PASA: metadatos y gestión de cuenta de bibliotecario';

    BEGIN
        PERFORM hash FROM biblioteca.cuenta LIMIT 1;
        RAISE EXCEPTION 'FALLO: el administrador leyó hashes';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: lectura de hash denegada (42501)';
    END;

    BEGIN
        EXECUTE 'INSERT INTO biblioteca.cuenta DEFAULT VALUES';
        RAISE EXCEPTION 'FALLO: el administrador escribió cuenta directamente';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: escritura directa en cuenta denegada (42501)';
    END;
END;
$$;
RESET SESSION AUTHORIZATION;

-- Auditor: las vistas pasan y las tablas base fallan por permisos.
SET SESSION AUTHORIZATION bib_auditor;
DO $$
BEGIN
    PERFORM count(*) FROM biblioteca.top_libros;
    PERFORM count(*) FROM biblioteca.lectores_que_mas_leen;
    PERFORM count(*) FROM biblioteca.morosos;
    PERFORM count(*) FROM biblioteca.avisos_mora;
    RAISE NOTICE 'PASA: lectura de las cuatro vistas de reportes';

    BEGIN
        PERFORM 1 FROM biblioteca.usuarios;
        RAISE EXCEPTION 'FALLO: el auditor consultó usuarios';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: SELECT en usuarios denegado (42501)';
    END;

    BEGIN
        PERFORM 1 FROM biblioteca.libros;
        RAISE EXCEPTION 'FALLO: el auditor consultó libros';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: SELECT en libros denegado (42501)';
    END;
END;
$$;
RESET SESSION AUTHORIZATION;

-- Login: la función de credenciales pasa; el acceso directo a tablas falla.
SET SESSION AUTHORIZATION bib_login;
DO $$
DECLARE
    v_suffix text := current_setting('s25.test_suffix');
    v_hash varchar(60);
    v_total integer;
BEGIN
    SELECT hash INTO v_hash
    FROM biblioteca.cuenta_para_login('lector-' || v_suffix);
    IF v_hash NOT LIKE '$2_%' THEN
        RAISE EXCEPTION 'FALLO: la función no devolvió el hash de la cuenta';
    END IF;

    SELECT count(*) INTO v_total
    FROM biblioteca.cuenta_para_login('no-existe-' || v_suffix);
    IF v_total <> 0 THEN
        RAISE EXCEPTION 'FALLO: la búsqueda de cuenta inexistente no quedó vacía';
    END IF;
    RAISE NOTICE 'PASA: login obtiene credenciales solo mediante la función';

    BEGIN
        PERFORM 1 FROM biblioteca.cuenta;
        RAISE EXCEPTION 'FALLO: login consultó cuenta directamente';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: SELECT directo en cuenta denegado (42501)';
    END;

    BEGIN
        PERFORM 1 FROM biblioteca.usuarios;
        RAISE EXCEPTION 'FALLO: login consultó usuarios directamente';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'PASA: SELECT en usuarios denegado (42501)';
    END;
END;
$$;
RESET SESSION AUTHORIZATION;

ROLLBACK;

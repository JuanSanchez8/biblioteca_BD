-- ============================================================
-- Cuentas de prueba de la aplicación (Hito 5)
-- Una cuenta por perfil. Contraseña de todas: biblioteca2026
-- Cada hash es bcrypt (costo 10) con su propio salt, generado con
--   node -e "console.log(require('bcryptjs').hashSync('biblioteca2026', 10))"
-- Script repetible: no duplica usuarios ni cuentas.
-- Se ejecuta como curso DESPUÉS de roles.sql (crea biblioteca.cuenta si falta).
--
--   usuario        perfil          usuario de biblioteca
--   admin          administrador   9000000002 Administrador Pruebas
--   auditor        auditor         9000000003 Auditor Pruebas
--   bibliotecario  bibliotecario   9000000001 Bibliotecario Pruebas (el de datos-prueba.sql)
--   lector         lector          9000000004 Lectora Pruebas (sin préstamos)
--   lector2        lector          1000000004 (lector semilla con préstamos en mora,
--                                  solo si ya se cargó lectores_semilla.csv)
-- ============================================================

\set ON_ERROR_STOP on
BEGIN;

SET search_path TO biblioteca;

-- 1. Usuarios de los perfiles internos y una lectora de pruebas.
INSERT INTO usuarios (documento, nombres, apellidos, correo, rol)
VALUES
    ('9000000002', 'Administrador', 'Pruebas', 'admin.pruebas@curso.edu.co',         'administrador'),
    ('9000000003', 'Auditor',       'Pruebas', 'auditor.pruebas@curso.edu.co',       'auditor'),
    ('9000000001', 'Bibliotecario', 'Pruebas', 'bibliotecario.pruebas@curso.edu.co', 'bibliotecario'),
    ('9000000004', 'Lectora',       'Pruebas', 'lectora.pruebas@curso.edu.co',       'lector')
ON CONFLICT DO NOTHING;

-- 2. Cuentas. Se enlazan por documento (los id_usuario son generados).
INSERT INTO cuenta (usuario, hash, perfil, id_usuario)
SELECT c.usuario, c.hash, u.rol, u.id_usuario
FROM (VALUES
    ('admin',         '$2b$10$1u39oAAPZ9vlJ/riYXQcF.AR4qw0uBksWMBf.OKghXRTE2uzQRirS', '9000000002'),
    ('auditor',       '$2b$10$XJwbcTso6XvUz7lBDPCzDetza29xZKnDG0XUSvA5e/1IA.3k8W7wu', '9000000003'),
    ('bibliotecario', '$2b$10$jnpZH7Nn6xKB5YiLgOVOd.LUQkJEnOB5KOIn/Yt6h.5JFVsLIssaW', '9000000001'),
    ('lector',        '$2b$10$BSBs8Y6aeeZ9zNFTopRmxO0dgFs/VBjXUdYBhikj4hOOY5FvGPVjW', '9000000004'),
    ('lector2',       '$2b$10$4PxUdkPKO0DePQZ6NAuIueIjQjmtGpDCKFu4HKHP5FW2PcH5MUf4S', '1000000004')
) AS c (usuario, hash, documento)
JOIN usuarios u ON u.documento = c.documento
ON CONFLICT DO NOTHING;

COMMIT;

SELECT c.usuario, c.perfil, u.documento, u.nombres || ' ' || u.apellidos AS nombre, c.activa
FROM biblioteca.cuenta c
JOIN biblioteca.usuarios u ON u.id_usuario = c.id_usuario
ORDER BY c.perfil, c.usuario;

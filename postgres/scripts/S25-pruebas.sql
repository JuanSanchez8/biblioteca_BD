\set ON_ERROR_STOP on
SET search_path TO salas;

-- Ejecutar después de S25-permisos.sql. Los errores que se esperan están
-- marcados; ON_ERROR_STOP se desactiva solo para esas sentencias.
\echo 'A4 - Estudiante: lecturas permitidas y escritura directa denegada'
SET ROLE s25_estudiante;
SELECT count(*) AS filas_agenda FROM agenda; -- pasa: 9

\set ON_ERROR_STOP off
SELECT * FROM estudiante; -- debe fallar: permiso
\set ON_ERROR_STOP on

-- El SAVEPOINT evita conservar la fila si el INSERT directo llegara a pasar.
BEGIN;
SAVEPOINT estudiante_insert_directo;
\set ON_ERROR_STOP off
INSERT INTO reserva (id, id_sala, codigo, inicio, fin, asistentes)
VALUES (99, 3, '2610005', dia(2) + time '13:00',
        dia(2) + time '14:00', 2); -- debe fallar: permiso
\set ON_ERROR_STOP on
ROLLBACK TO SAVEPOINT estudiante_insert_directo;
COMMIT;

\set ON_ERROR_STOP off
CALL reservar('2610005', 3, dia(2) + time '13:00',
              dia(2) + time '14:00', 2); -- debe fallar: estudiante sancionada
\set ON_ERROR_STOP on

CALL reservar('2610006', 3, dia(2) + time '13:00',
              dia(2) + time '14:00', 2); -- pasa: reserva 10
CALL cancelar(10); -- pasa
CALL reservar('2610004', 2, dia(3) + time '08:00',
              dia(3) + time '10:00', 4); -- pasa: reserva 11

\set ON_ERROR_STOP off
UPDATE sala SET activa = true WHERE id_sala = 4; -- debe fallar: permiso
SELECT * FROM uso_salas; -- debe fallar: permiso
\set ON_ERROR_STOP on
RESET ROLE;

\echo 'A4 - Coordinación: permisos por tabla y columna, además de triggers'
SET ROLE s25_coordinacion;
UPDATE sala SET activa = true WHERE id_sala = 4; -- pasa
INSERT INTO sala_recurso VALUES (4, 'pantalla'); -- pasa

\set ON_ERROR_STOP off
DELETE FROM sala WHERE id_sala = 4; -- debe fallar: permiso
DELETE FROM reserva WHERE id = 9; -- debe fallar: permiso
UPDATE reserva SET inicio = inicio + interval '1 hour' WHERE id = 6;
-- debe fallar: permiso por columna
\set ON_ERROR_STOP on

UPDATE reserva SET estado = 'cumplida' WHERE id = 9; -- pasa
UPDATE reserva SET estado = 'no_asistio' WHERE id = 7; -- pasa y sanciona a Felipe
SELECT codigo, sancionado_hasta - CURRENT_DATE AS dias
FROM estudiante
WHERE sancionado_hasta IS NOT NULL; -- Elena: 30 días; Felipe: 7 días

-- Se revierte el cambio si el trigger no rechaza la reactivación.
BEGIN;
SAVEPOINT reactivar_reserva_en_conflicto;
\set ON_ERROR_STOP off
UPDATE reserva SET estado = 'activa' WHERE id = 5;
-- debe fallar: la sala ya está reservada en ese horario
\set ON_ERROR_STOP on
ROLLBACK TO SAVEPOINT reactivar_reserva_en_conflicto;
COMMIT;

UPDATE estudiante SET sancionado_hasta = NULL
WHERE codigo = '2610005'; -- pasa
\set ON_ERROR_STOP off
UPDATE estudiante SET correo = 'otro@correo-ejemplo.edu.co'
WHERE codigo = '2610005'; -- debe fallar: permiso por columna
\set ON_ERROR_STOP on
RESET ROLE;

\echo 'A4 - Auditor: acceso al reporte, no a la agenda'
SET ROLE s25_auditor;
SELECT count(*) AS filas_reporte FROM uso_salas; -- pasa: 4
\set ON_ERROR_STOP off
SELECT * FROM agenda; -- debe fallar: permiso
\set ON_ERROR_STOP on
RESET ROLE;

\echo 'A4 - Monitor: permiso heredado del rol de grupo'
SET ROLE s25_juan;
SELECT count(*) AS filas_agenda FROM agenda; -- pasa: 11
\set ON_ERROR_STOP off
SELECT * FROM sala; -- debe fallar: permiso
\set ON_ERROR_STOP on
RESET ROLE;

\echo 'Fin de las pruebas A4. Para repetir desde cero, volver a cargar S25-salas.sql y S25-permisos.sql.'

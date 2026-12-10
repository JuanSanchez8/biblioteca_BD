\set ON_ERROR_STOP on

SET search_path TO salas;

-- Permite volver a ejecutar este archivo sin dejar roles ni permisos anteriores.
DO $$
DECLARE
    r text;
BEGIN
    FOREACH r IN ARRAY ARRAY[
        's25_estudiante',
        's25_coordinacion',
        's25_auditor',
        's25_juan',
        's25_sofia',
        's25_monitores'
    ]
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('DROP OWNED BY %I', r);
            EXECUTE format('DROP ROLE %I', r);
        END IF;
    END LOOP;
END;
$$;

-- A1. Roles de la aplicación y acceso al esquema.
CREATE ROLE s25_estudiante   LOGIN PASSWORD 'estudiante2026';
CREATE ROLE s25_coordinacion LOGIN PASSWORD 'coordinacion2026';
CREATE ROLE s25_auditor      LOGIN PASSWORD 'auditor2026';

GRANT USAGE ON SCHEMA salas
    TO s25_estudiante, s25_coordinacion, s25_auditor;
REVOKE EXECUTE ON ALL ROUTINES IN SCHEMA salas FROM PUBLIC;

-- A2. Los procedimientos son la única puerta para crear y cancelar reservas.
ALTER PROCEDURE reservar(varchar, integer, timestamp, timestamp, integer)
    SECURITY DEFINER SET search_path = salas, pg_temp;
ALTER PROCEDURE cancelar(integer)
    SECURITY DEFINER SET search_path = salas, pg_temp;

-- Estudiante: consulta la agenda y reserva mediante los procedimientos.
GRANT SELECT ON sala, sala_recurso, agenda TO s25_estudiante;
GRANT EXECUTE ON PROCEDURE reservar(varchar, integer, timestamp, timestamp, integer),
                           cancelar(integer) TO s25_estudiante;
GRANT EXECUTE ON FUNCTION dia(integer), horas_semana(varchar, date)
    TO s25_estudiante;

-- Coordinación: administra salas y recursos, pero no borra salas ni reservas.
GRANT SELECT, INSERT, UPDATE ON sala TO s25_coordinacion;
GRANT SELECT, INSERT, DELETE ON sala_recurso TO s25_coordinacion;
GRANT SELECT ON estudiante, reserva, agenda, uso_salas TO s25_coordinacion;
GRANT UPDATE (estado) ON reserva TO s25_coordinacion;
GRANT UPDATE (sancionado_hasta) ON estudiante TO s25_coordinacion;
GRANT EXECUTE ON PROCEDURE reservar(varchar, integer, timestamp, timestamp, integer),
                           cancelar(integer) TO s25_coordinacion;
GRANT EXECUTE ON FUNCTION dia(integer), sala_libre(integer, timestamp, timestamp, integer),
                          horas_semana(varchar, date) TO s25_coordinacion;

-- Auditor: consulta únicamente el reporte agregado, sin datos personales.
GRANT SELECT ON uso_salas TO s25_auditor;

-- A3. Los monitores heredan del rol de grupo permiso para leer la agenda.
CREATE ROLE s25_monitores NOLOGIN;
GRANT USAGE ON SCHEMA salas TO s25_monitores;
GRANT SELECT ON agenda TO s25_monitores;
CREATE ROLE s25_juan LOGIN PASSWORD 'juan2026' IN ROLE s25_monitores;
CREATE ROLE s25_sofia LOGIN PASSWORD 'sofia2026' IN ROLE s25_monitores;

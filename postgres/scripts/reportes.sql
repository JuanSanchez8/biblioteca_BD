\set ON_ERROR_STOP on

-- Los cuatro reportes se implementan como vistas para que el auditor no
-- requiera permisos sobre las tablas base.
SELECT isbn, titulo, total_prestamos
FROM biblioteca.top_libros
ORDER BY total_prestamos DESC, titulo ASC;

SELECT id_usuario, nombres, apellidos, total_libros_leidos
FROM biblioteca.lectores_que_mas_leen
ORDER BY nombres, apellidos;

SELECT id_usuario, nombres, apellidos, correo, telefono
FROM biblioteca.morosos
ORDER BY apellidos, nombres;

SELECT id_lector, nombres, apellidos, correo, telefono, isbn, titulo,
       fecha_hora_prestamo, fecha_vencimiento
FROM biblioteca.avisos_mora
ORDER BY apellidos, nombres, fecha_vencimiento;
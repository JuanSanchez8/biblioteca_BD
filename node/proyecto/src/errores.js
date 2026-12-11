// Traducción de errores de PostgreSQL (SQLSTATE) a códigos HTTP (S24, sección 8.4).
// Al cliente nunca se le muestra el error interno de la base: se registra en la
// consola del servidor y se responde un mensaje propio.

export class ErrorApi extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

// Mensajes amigables para las restricciones conocidas del esquema.
const RESTRICCIONES = {
  libros_pkey: 'Ya existe un libro con ese ISBN',
  libros_isbn_check: 'El ISBN debe tener 10 o 13 dígitos',
  libros_anio_publicacion_check: 'El año de publicación debe estar entre 1000 y 2100',
  usuarios_documento_key: 'Ya existe un usuario con ese documento',
  usuarios_correo_key: 'Ya existe un usuario con ese correo',
  usuarios_correo_check: 'El correo no tiene un formato válido',
  cuenta_usuario_key: 'Ya existe una cuenta con ese nombre de usuario',
  uq_ejemplar_un_prestamo_abierto: 'El ejemplar ya tiene un préstamo abierto',
  ejemplares_pkey: 'Ese ejemplar ya existe',
};

export function manejarError(err, req, res, _next) {
  if (err instanceof ErrorApi) {
    return res.status(err.status).json({ error: err.message });
  }
  // JSON mal formado en el cuerpo (lo detecta express.json()).
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido' });
  }

  const amigable = err.constraint ? RESTRICCIONES[err.constraint] : undefined;

  switch (err.code) {
    case '23505': // unique_violation
      return res.status(409).json({ error: amigable ?? 'Ya existe un registro con esos datos' });
    case '23503': // foreign_key_violation
      return res.status(409).json({ error: 'La operación hace referencia a datos que no existen o que están en uso' });
    case '23514': // check_violation
    case '23502': // not_null_violation
    case '22P02': // invalid_text_representation
    case '22001': // string_data_right_truncation
    case '22003': // numeric_value_out_of_range
    case '22007': // invalid_datetime_format
    case '22008': // datetime_field_overflow
      return res.status(400).json({ error: amigable ?? 'Algún dato no tiene el formato o el valor permitido' });
    case '22023': // invalid_parameter_value: lo lanzan nuestras funciones con mensajes propios
      return res.status(400).json({ error: err.message });
    case 'P0001': // RAISE EXCEPTION de un procedimiento o trigger del Hito 4: regla de negocio
      return res.status(422).json({ error: err.message });
    case '42501': // insufficient_privilege: el rol de la base no tiene permiso
      return res.status(403).json({ error: 'No tiene permiso para realizar esta operación' });
    default:
      console.error('[error interno]', err);
      return res.status(500).json({ error: 'Error interno del servidor' });
  }
}

// ---- Validación de datos de entrada ----

export function texto(valor, nombre, { requerido = true, max = 200 } = {}) {
  if (valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === '')) {
    if (requerido) throw new ErrorApi(400, `Falta el campo "${nombre}"`);
    return null;
  }
  if (typeof valor !== 'string') throw new ErrorApi(400, `El campo "${nombre}" debe ser texto`);
  const limpio = valor.trim();
  if (limpio.length > max) throw new ErrorApi(400, `El campo "${nombre}" admite máximo ${max} caracteres`);
  return limpio;
}

export function entero(valor, nombre, { requerido = true, min = 1, max = 2147483647 } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) throw new ErrorApi(400, `Falta el campo "${nombre}"`);
    return null;
  }
  const n = Number(valor);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new ErrorApi(400, `El campo "${nombre}" debe ser un entero entre ${min} y ${max}`);
  }
  return n;
}

export function booleano(valor, nombre, { requerido = true } = {}) {
  if (valor === undefined || valor === null) {
    if (requerido) throw new ErrorApi(400, `Falta el campo "${nombre}"`);
    return null;
  }
  if (typeof valor === 'boolean') return valor;
  if (valor === 'true') return true;
  if (valor === 'false') return false;
  throw new ErrorApi(400, `El campo "${nombre}" debe ser true o false`);
}

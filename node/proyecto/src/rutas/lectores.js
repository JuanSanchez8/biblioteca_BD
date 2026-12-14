// Lectores: gestión por el bibliotecario. La política RLS de roles.sql limita al
// rol bib_bibliotecario a filas con rol = 'lector', así que no ve ni toca otros perfiles.
import { Router } from 'express';
import { requiere } from '../auth.js';
import { ErrorApi, texto, entero, booleano } from '../errores.js';
import { objetosCsv } from '../carga-csv.js';

export const rutasLectores = Router();

const SELECT_LECTOR = `
  SELECT u.id_usuario, u.documento, u.nombres, u.apellidos, u.correo, u.telefono,
         u.usuario_activo AS activo,
         EXISTS (SELECT 1 FROM prestamos p
                 WHERE p.id_lector = u.id_usuario
                   AND p.fecha_devolucion IS NULL
                   AND p.fecha_vencimiento < CURRENT_DATE) AS en_mora,
         (SELECT count(*)::int FROM prestamos p
          WHERE p.id_lector = u.id_usuario AND p.fecha_devolucion IS NULL) AS prestamos_abiertos
  FROM usuarios u`;

function idLector(req) {
  return entero(req.params.id, 'id');
}

/**
 * @openapi
 * /lectores:
 *   get:
 *     tags: [Lectores]
 *     summary: Listar o buscar lectores
 *     description: Solo bibliotecario. Busca por documento, nombre, apellido o correo.
 *     parameters:
 *       - { in: query, name: q, schema: { type: string }, example: '1000000001' }
 *       - { in: query, name: incluir_inactivos, schema: { type: boolean } }
 *     responses:
 *       200:
 *         description: Lista de lectores con su estado de mora
 *         content: { application/json: { schema: { type: array, items: { $ref: '#/components/schemas/Lector' } } } }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasLectores.get('/lectores', requiere('bibliotecario'), async (req, res) => {
  const q = texto(req.query.q, 'q', { requerido: false, max: 100 });
  const inactivos = booleano(req.query.incluir_inactivos, 'incluir_inactivos', { requerido: false }) === true;
  const { rows } = await req.db.query(
    `${SELECT_LECTOR}
     WHERE u.rol = 'lector'
       AND ($1::text IS NULL
            OR u.documento = $1
            OR u.nombres ILIKE '%' || $1 || '%'
            OR u.apellidos ILIKE '%' || $1 || '%'
            OR u.correo ILIKE '%' || $1 || '%')
       AND ($2 OR u.usuario_activo)
     ORDER BY u.apellidos, u.nombres`,
    [q, inactivos],
  );
  res.json(rows);
});

/**
 * @openapi
 * /lectores/{id}:
 *   get:
 *     tags: [Lectores]
 *     summary: Consultar un lector
 *     parameters: [ { $ref: '#/components/parameters/IdUsuario' } ]
 *     responses:
 *       200:
 *         description: El lector
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Lector' } } }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLectores.get('/lectores/:id', requiere('bibliotecario'), async (req, res) => {
  const { rows } = await req.db.query(`${SELECT_LECTOR} WHERE u.id_usuario = $1 AND u.rol = 'lector'`, [idLector(req)]);
  if (rows.length === 0) throw new ErrorApi(404, 'No existe un lector con ese id');
  res.json(rows[0]);
});

/**
 * @openapi
 * /lectores/{id}/prestamos:
 *   get:
 *     tags: [Lectores]
 *     summary: Historial de préstamos de un lector
 *     description: Solo bibliotecario. Usa la función `prestamos_de` (SECURITY DEFINER).
 *     parameters: [ { $ref: '#/components/parameters/IdUsuario' } ]
 *     responses:
 *       200:
 *         description: Préstamos del lector, del más reciente al más antiguo
 *         content: { application/json: { schema: { type: array, items: { $ref: '#/components/schemas/Prestamo' } } } }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLectores.get('/lectores/:id/prestamos', requiere('bibliotecario'), async (req, res) => {
  const id = idLector(req);
  const existe = await req.db.query("SELECT 1 FROM usuarios WHERE id_usuario = $1 AND rol = 'lector'", [id]);
  if (existe.rows.length === 0) throw new ErrorApi(404, 'No existe un lector con ese id');
  const { rows } = await req.db.query('SELECT * FROM prestamos_de($1)', [id]);
  res.json(rows);
});

/**
 * @openapi
 * /lectores:
 *   post:
 *     tags: [Lectores]
 *     summary: Registrar un lector
 *     description: Solo bibliotecario. El rol del nuevo usuario siempre es `lector`.
 *     requestBody:
 *       required: true
 *       content: { application/json: { schema: { $ref: '#/components/schemas/LectorEntrada' } } }
 *     responses:
 *       201:
 *         description: Lector creado
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Lector' } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
rutasLectores.post('/lectores', requiere('bibliotecario'), async (req, res) => {
  const b = req.body ?? {};
  const { rows } = await req.db.query(
    `INSERT INTO usuarios (documento, nombres, apellidos, correo, telefono, rol)
     VALUES ($1, $2, $3, $4, $5, 'lector')
     RETURNING id_usuario`,
    [
      texto(b.documento, 'documento', { max: 20 }),
      texto(b.nombres, 'nombres', { max: 80 }),
      texto(b.apellidos, 'apellidos', { max: 80 }),
      texto(b.correo, 'correo', { max: 120 }),
      texto(b.telefono, 'telefono', { requerido: false, max: 20 }),
    ],
  );
  const id = rows[0].id_usuario;
  const lector = await req.db.query(`${SELECT_LECTOR} WHERE u.id_usuario = $1`, [id]);
  res.status(201).location(`/lectores/${id}`).json(lector.rows[0]);
});

rutasLectores.post('/lectores/carga-csv', requiere('bibliotecario'), async (req, res) => {
  const contenido = texto(req.body?.csv, 'csv', { max: 3_000_000 });
  const filas = objetosCsv(contenido);
  if (filas.length === 0) throw new ErrorApi(400, 'El archivo CSV no contiene filas de datos');

  let cargados = 0;
  const rechazados = [];
  for (let i = 0; i < filas.length; i++) {
    const fila = filas[i];
    try {
      await req.db.query(
        `INSERT INTO usuarios (documento, nombres, apellidos, correo, telefono, rol)
         VALUES ($1, $2, $3, $4, $5, 'lector')`,
        [
          texto(fila.documento, 'documento', { max: 20 }),
          texto(fila.nombres, 'nombres', { max: 80 }),
          texto(fila.apellidos, 'apellidos', { max: 80 }),
          texto(fila.correo, 'correo', { max: 120 }),
          fila.telefono ? texto(fila.telefono, 'telefono', { max: 20 }) : null,
        ],
      );
      cargados++;
    } catch (err) {
      rechazados.push({
        linea: i + 2,
        documento: fila.documento || null,
        motivo: err instanceof ErrorApi ? err.message : 'Documento o correo duplicado/formato inválido',
      });
    }
  }
  res.status(rechazados.length ? 207 : 201).json({ cargados, rechazados });
});

/**
 * @openapi
 * /lectores/{id}:
 *   put:
 *     tags: [Lectores]
 *     summary: Editar un lector
 *     description: Solo bibliotecario. El documento no se puede cambiar (no hay permiso sobre esa columna). Con `activo` se puede reactivar.
 *     parameters: [ { $ref: '#/components/parameters/IdUsuario' } ]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nombres, apellidos, correo]
 *             properties:
 *               nombres: { type: string }
 *               apellidos: { type: string }
 *               correo: { type: string }
 *               telefono: { type: string }
 *               activo: { type: boolean }
 *     responses:
 *       200:
 *         description: Lector actualizado
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Lector' } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
rutasLectores.put('/lectores/:id', requiere('bibliotecario'), async (req, res) => {
  const b = req.body ?? {};
  const id = idLector(req);
  const activo = booleano(b.activo, 'activo', { requerido: false });
  const { rowCount } = await req.db.query(
    `UPDATE usuarios
     SET nombres = $2, apellidos = $3, correo = $4, telefono = $5
     WHERE id_usuario = $1 AND rol = 'lector'`,
    [
      id,
      texto(b.nombres, 'nombres', { max: 80 }),
      texto(b.apellidos, 'apellidos', { max: 80 }),
      texto(b.correo, 'correo', { max: 120 }),
      texto(b.telefono, 'telefono', { requerido: false, max: 20 }),
    ],
  );
  if (rowCount === 0) throw new ErrorApi(404, 'No existe un lector con ese id');
  if (activo !== null) {
    await req.db.query('UPDATE usuarios SET usuario_activo = $2 WHERE id_usuario = $1', [id, activo]);
  }
  const { rows } = await req.db.query(`${SELECT_LECTOR} WHERE u.id_usuario = $1`, [id]);
  res.json(rows[0]);
});

/**
 * @openapi
 * /lectores/{id}:
 *   delete:
 *     tags: [Lectores]
 *     summary: Dar de baja un lector
 *     description: Solo bibliotecario. **No borra**, inactiva (`usuario_activo = false`). No se permite si tiene préstamos abiertos.
 *     parameters: [ { $ref: '#/components/parameters/IdUsuario' } ]
 *     responses:
 *       204: { description: Lector dado de baja }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasLectores.delete('/lectores/:id', requiere('bibliotecario'), async (req, res) => {
  const id = idLector(req);
  const { rows } = await req.db.query(
    'SELECT count(*)::int AS abiertos FROM prestamos WHERE id_lector = $1 AND fecha_devolucion IS NULL',
    [id],
  );
  if (rows[0].abiertos > 0) {
    throw new ErrorApi(422, 'No se puede dar de baja: el lector tiene préstamos sin devolver');
  }
  const { rowCount } = await req.db.query(
    "UPDATE usuarios SET usuario_activo = false WHERE id_usuario = $1 AND rol = 'lector'",
    [id],
  );
  if (rowCount === 0) throw new ErrorApi(404, 'No existe un lector con ese id');
  res.status(204).end();
});

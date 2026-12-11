// Préstamos y devoluciones (bibliotecario) e historial propio (lector).
// Las reglas (mora, disponibilidad, lector activo…) están en los procedimientos y
// triggers del Hito 4: la API solo los llama y traduce sus errores (P0001 → 422).
import { Router } from 'express';
import { requiere } from '../auth.js';
import { ErrorApi, texto, entero, booleano } from '../errores.js';

export const rutasPrestamos = Router();

const SELECT_PRESTAMO = `
  SELECT p.id_lector, u.documento, u.nombres || ' ' || u.apellidos AS lector,
         p.isbn, l.titulo, p.id_ejemplar, p.fecha_hora_prestamo,
         p.fecha_vencimiento, p.fecha_devolucion,
         (p.fecha_devolucion IS NULL AND p.fecha_vencimiento < CURRENT_DATE) AS en_mora
  FROM prestamos p
  JOIN usuarios u ON u.id_usuario = p.id_lector
  JOIN libros l   ON l.isbn = p.isbn`;

// El lector se puede indicar por id_lector o por documento (más cómodo en el mostrador).
async function resolverLector(db, b) {
  const id = entero(b.id_lector, 'id_lector', { requerido: false });
  if (id) return id;
  const documento = texto(b.documento, 'documento', { requerido: false, max: 20 });
  if (!documento) throw new ErrorApi(400, 'Indique el lector con "id_lector" o "documento"');
  const { rows } = await db.query("SELECT id_usuario FROM usuarios WHERE documento = $1 AND rol = 'lector'", [documento]);
  if (rows.length === 0) throw new ErrorApi(404, 'No existe un lector con ese documento');
  return rows[0].id_usuario;
}

/**
 * @openapi
 * /prestamos:
 *   get:
 *     tags: [Préstamos]
 *     summary: Listar préstamos
 *     description: Solo bibliotecario.
 *     parameters:
 *       - { in: query, name: abiertos, schema: { type: boolean }, description: 'true = sin devolver, false = devueltos' }
 *       - { in: query, name: en_mora, schema: { type: boolean }, description: 'true = solo los vencidos sin devolver' }
 *       - { in: query, name: id_lector, schema: { type: integer } }
 *       - { in: query, name: isbn, schema: { type: string } }
 *     responses:
 *       200:
 *         description: Préstamos, del más reciente al más antiguo
 *         content: { application/json: { schema: { type: array, items: { $ref: '#/components/schemas/Prestamo' } } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasPrestamos.get('/prestamos', requiere('bibliotecario'), async (req, res) => {
  const abiertos = booleano(req.query.abiertos, 'abiertos', { requerido: false });
  const enMora = booleano(req.query.en_mora, 'en_mora', { requerido: false }) === true;
  const idLector = entero(req.query.id_lector, 'id_lector', { requerido: false });
  const isbn = texto(req.query.isbn, 'isbn', { requerido: false, max: 13 });
  const { rows } = await req.db.query(
    `${SELECT_PRESTAMO}
     WHERE ($1::boolean IS NULL OR (p.fecha_devolucion IS NULL) = $1)
       AND (NOT $2 OR (p.fecha_devolucion IS NULL AND p.fecha_vencimiento < CURRENT_DATE))
       AND ($3::int IS NULL OR p.id_lector = $3)
       AND ($4::text IS NULL OR p.isbn = $4)
     ORDER BY p.fecha_hora_prestamo DESC`,
    [abiertos, enMora, idLector, isbn],
  );
  res.json(rows);
});

/**
 * @openapi
 * /prestamos:
 *   post:
 *     tags: [Préstamos]
 *     summary: Registrar un préstamo
 *     description: |
 *       Solo bibliotecario. Llama al procedimiento `registrar_prestamo` del Hito 4 con el bibliotecario
 *       **de la sesión**. Si no se indica `id_ejemplar`, se toma el primer ejemplar disponible del libro.
 *       Las reglas (lector en mora, máximo de préstamos, ejemplar no disponible…) responden 422.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [isbn]
 *             properties:
 *               documento: { type: string, example: '1000000005', description: 'Documento del lector (o usar id_lector)' }
 *               id_lector: { type: integer }
 *               isbn: { type: string, example: '9780307474728' }
 *               id_ejemplar: { type: integer, example: 1 }
 *               dias: { type: integer, example: 14, description: 'Plazo en días (por defecto 14)' }
 *     responses:
 *       201:
 *         description: Préstamo registrado
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Prestamo' } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasPrestamos.post('/prestamos', requiere('bibliotecario'), async (req, res) => {
  const b = req.body ?? {};
  const idLector = await resolverLector(req.db, b);
  const isbn = texto(b.isbn, 'isbn', { max: 13 });
  const dias = entero(b.dias, 'dias', { requerido: false, min: 1, max: 90 }) ?? 14;
  let idEjemplar = entero(b.id_ejemplar, 'id_ejemplar', { requerido: false });

  if (!idEjemplar) {
    const libro = await req.db.query('SELECT 1 FROM libros WHERE isbn = $1', [isbn]);
    if (libro.rows.length === 0) throw new ErrorApi(404, 'No existe un libro con ese ISBN');
    const { rows } = await req.db.query(
      "SELECT min(id_ejemplar) AS id FROM ejemplares WHERE isbn = $1 AND estado = 'disponible'",
      [isbn],
    );
    if (!rows[0].id) throw new ErrorApi(422, 'No hay ejemplares disponibles de ese libro');
    idEjemplar = rows[0].id;
  }

  await req.db.query('CALL registrar_prestamo($1, $2, $3, $4, $5)', [
    idLector, isbn, idEjemplar, req.sesion.id_usuario, dias,
  ]);

  const { rows } = await req.db.query(
    `${SELECT_PRESTAMO} WHERE p.isbn = $1 AND p.id_ejemplar = $2 AND p.fecha_devolucion IS NULL`,
    [isbn, idEjemplar],
  );
  res.status(201).location(`/lectores/${idLector}/prestamos`).json(rows[0]);
});

/**
 * @openapi
 * /prestamos/{isbn}/{id_ejemplar}/devolucion:
 *   post:
 *     tags: [Préstamos]
 *     summary: Registrar la devolución de un préstamo
 *     description: |
 *       Solo bibliotecario. Llama al procedimiento `registrar_devolucion` del Hito 4 (los triggers
 *       devuelven el ejemplar a `disponible`). El préstamo abierto se identifica por su ejemplar
 *       (ISBN + número): la base garantiza que un ejemplar tiene a lo sumo un préstamo abierto
 *       (índice `uq_ejemplar_un_prestamo_abierto`). Responde los días de retraso, si los hubo.
 *     parameters:
 *       - $ref: '#/components/parameters/Isbn'
 *       - { in: path, name: id_ejemplar, required: true, schema: { type: integer }, example: 1 }
 *     responses:
 *       200:
 *         description: Devolución registrada
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - { $ref: '#/components/schemas/Prestamo' }
 *                 - { type: object, properties: { dias_retraso: { type: integer } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasPrestamos.post('/prestamos/:isbn/:id_ejemplar/devolucion', requiere('bibliotecario'), async (req, res) => {
  const isbn = req.params.isbn;
  const idEjemplar = entero(req.params.id_ejemplar, 'id_ejemplar');
  const abierto = await req.db.query(
    'SELECT id_lector FROM prestamos WHERE isbn = $1 AND id_ejemplar = $2 AND fecha_devolucion IS NULL',
    [isbn, idEjemplar],
  );
  if (abierto.rows.length === 0) throw new ErrorApi(404, 'No hay un préstamo abierto para ese ejemplar');
  const idLector = abierto.rows[0].id_lector;

  await req.db.query('CALL registrar_devolucion($1, $2, $3)', [idLector, isbn, idEjemplar]);

  const { rows } = await req.db.query(
    `${SELECT_PRESTAMO}
     WHERE p.id_lector = $1 AND p.isbn = $2 AND p.id_ejemplar = $3 AND p.fecha_devolucion IS NOT NULL
     ORDER BY p.fecha_hora_prestamo DESC LIMIT 1`,
    [idLector, isbn, idEjemplar],
  );
  const p = rows[0];
  const retraso = Math.max(0, Math.round((new Date(p.fecha_devolucion) - new Date(p.fecha_vencimiento)) / 86400000));
  res.json({ ...p, dias_retraso: retraso });
});

/**
 * @openapi
 * /mis-prestamos:
 *   get:
 *     tags: [Préstamos]
 *     summary: Historial del lector que inició sesión
 *     description: |
 *       Solo lector. El documento sale **de la sesión**, nunca de la URL: un lector no puede ver
 *       los préstamos de otro. Usa la función `prestamos_de` (SECURITY DEFINER).
 *     responses:
 *       200:
 *         description: Préstamos propios, con indicador de mora
 *         content: { application/json: { schema: { type: array, items: { $ref: '#/components/schemas/Prestamo' } } } }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasPrestamos.get('/mis-prestamos', requiere('lector'), async (req, res) => {
  const { rows } = await req.db.query('SELECT * FROM prestamos_de($1)', [req.sesion.id_usuario]);
  res.json(rows);
});

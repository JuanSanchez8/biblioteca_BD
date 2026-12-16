// Libros: catálogo (lector y bibliotecario) y gestión (solo bibliotecario).
import { Router } from 'express';
import { requiere } from '../auth.js';
import { enTransaccion } from '../db.js';
import { ErrorApi, texto, entero, booleano } from '../errores.js';
import { objetosCsv } from '../carga-csv.js';

export const rutasLibros = Router();

const SELECT_LIBRO = `
  SELECT l.isbn, l.titulo, a.nombre_autor AS autor, c.genero AS categoria,
         l.editorial, l.anio_publicacion, l.libro_activo AS activo,
         count(e.id_ejemplar)::int AS ejemplares,
         count(e.id_ejemplar) FILTER (WHERE e.estado = 'disponible')::int AS disponibles
  FROM libros l
  JOIN autor a      ON a.id_autor = l.id_autor
  JOIN categorias c ON c.id_categoria = l.id_categoria
  LEFT JOIN ejemplares e ON e.isbn = l.isbn`;
const AGRUPAR = 'GROUP BY l.isbn, a.nombre_autor, c.genero';

function isbn(valor) {
  const v = texto(valor, 'isbn', { max: 13 });
  if (!/^[0-9]{10}([0-9]{3})?$/.test(v)) throw new ErrorApi(400, 'El ISBN debe tener 10 o 13 dígitos');
  return v;
}

async function buscarLibro(db, valorIsbn) {
  const { rows } = await db.query(`${SELECT_LIBRO} WHERE l.isbn = $1 ${AGRUPAR}`, [valorIsbn]);
  return rows[0];
}

// Busca el autor o la categoría por nombre y los crea si no existen. Devuelve el id.
async function idAutor(cliente, nombre) {
  await cliente.query('INSERT INTO autor (nombre_autor) VALUES ($1) ON CONFLICT (nombre_autor) DO NOTHING', [nombre]);
  const { rows } = await cliente.query('SELECT id_autor FROM autor WHERE nombre_autor = $1', [nombre]);
  return rows[0].id_autor;
}
async function idCategoria(cliente, nombre) {
  await cliente.query('INSERT INTO categorias (genero) VALUES ($1) ON CONFLICT (genero) DO NOTHING', [nombre]);
  const { rows } = await cliente.query('SELECT id_categoria FROM categorias WHERE genero = $1', [nombre]);
  return rows[0].id_categoria;
}

/**
 * @openapi
 * /libros:
 *   get:
 *     tags: [Libros]
 *     summary: Consultar el catálogo
 *     description: Busca por título, autor, categoría o ISBN e indica cuántos ejemplares hay disponibles. Lector y bibliotecario.
 *     parameters:
 *       - { in: query, name: q, schema: { type: string }, example: garcía, description: Texto a buscar }
 *       - { in: query, name: incluir_inactivos, schema: { type: boolean }, description: 'Solo bibliotecario: incluye libros dados de baja' }
 *     responses:
 *       200:
 *         description: Lista de libros
 *         content: { application/json: { schema: { type: array, items: { $ref: '#/components/schemas/Libro' } } } }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasLibros.get('/libros', requiere('lector', 'bibliotecario'), async (req, res) => {
  const q = texto(req.query.q, 'q', { requerido: false, max: 100 });
  const inactivos =
    req.sesion.perfil === 'bibliotecario' &&
    booleano(req.query.incluir_inactivos, 'incluir_inactivos', { requerido: false }) === true;

  const { rows } = await req.db.query(
    `${SELECT_LIBRO}
     WHERE ($1::text IS NULL
            OR l.titulo ILIKE '%' || $1 || '%'
            OR a.nombre_autor ILIKE '%' || $1 || '%'
            OR c.genero ILIKE '%' || $1 || '%'
            OR l.isbn = $1)
       AND ($2 OR l.libro_activo)
     ${AGRUPAR}
     ORDER BY l.titulo`,
    [q, inactivos],
  );
  res.json(rows);
});

/**
 * @openapi
 * /libros/{isbn}:
 *   get:
 *     tags: [Libros]
 *     summary: Consultar un libro y sus ejemplares
 *     parameters: [ { $ref: '#/components/parameters/Isbn' } ]
 *     responses:
 *       200:
 *         description: El libro, con la lista de ejemplares y su estado
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Libro' } } }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLibros.get('/libros/:isbn', requiere('lector', 'bibliotecario'), async (req, res) => {
  const libro = await buscarLibro(req.db, req.params.isbn);
  if (!libro || (!libro.activo && req.sesion.perfil === 'lector')) {
    throw new ErrorApi(404, 'No existe un libro con ese ISBN');
  }
  const { rows } = await req.db.query(
    'SELECT id_ejemplar, estado FROM ejemplares WHERE isbn = $1 ORDER BY id_ejemplar',
    [libro.isbn],
  );
  res.json({ ...libro, lista_ejemplares: rows });
});

/**
 * @openapi
 * /libros:
 *   post:
 *     tags: [Libros]
 *     summary: Registrar un libro con sus ejemplares
 *     description: Solo bibliotecario. Crea el autor y la categoría si no existen (todo en una transacción).
 *     requestBody:
 *       required: true
 *       content: { application/json: { schema: { $ref: '#/components/schemas/LibroEntrada' } } }
 *     responses:
 *       201:
 *         description: Libro creado
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Libro' } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
rutasLibros.post('/libros', requiere('bibliotecario'), async (req, res) => {
  const b = req.body ?? {};
  const datos = {
    isbn: isbn(b.isbn),
    titulo: texto(b.titulo, 'titulo', { max: 200 }),
    autor: texto(b.autor, 'autor', { max: 120 }),
    categoria: texto(b.categoria, 'categoria', { max: 60 }),
    editorial: texto(b.editorial, 'editorial', { requerido: false, max: 100 }),
    anio: entero(b.anio_publicacion, 'anio_publicacion', { requerido: false, min: 1000, max: 2100 }),
    ejemplares: entero(b.ejemplares, 'ejemplares', { requerido: false, min: 1, max: 100 }) ?? 1,
  };

  const libro = await enTransaccion(req.db, async (cliente) => {
    const autor = await idAutor(cliente, datos.autor);
    const categoria = await idCategoria(cliente, datos.categoria);
    await cliente.query(
      `INSERT INTO libros (isbn, id_categoria, id_autor, titulo, editorial, anio_publicacion)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [datos.isbn, categoria, autor, datos.titulo, datos.editorial, datos.anio],
    );
    await cliente.query(
      'INSERT INTO ejemplares (isbn, id_ejemplar) SELECT $1, g FROM generate_series(1, $2::int) AS g',
      [datos.isbn, datos.ejemplares],
    );
    return buscarLibro(cliente, datos.isbn);
  });

  res.status(201).location(`/libros/${libro.isbn}`).json(libro);
});

rutasLibros.post('/libros/carga-csv', requiere('bibliotecario'), async (req, res) => {
  const contenido = texto(req.body?.csv, 'csv', { max: 3_000_000 });
  const filas = objetosCsv(contenido);
  if (filas.length === 0) throw new ErrorApi(400, 'El archivo CSV no contiene filas de datos');

  const resultado = await enTransaccion(req.db, async (cliente) => {
    let cargados = 0;
    const rechazados = [];

    for (let i = 0; i < filas.length; i++) {
      const fila = filas[i];
      try {
        const datos = {
          isbn: isbn(fila.isbn),
          titulo: texto(fila.titulo, 'titulo', { max: 200 }),
          autor: texto(fila.autor, 'autor', { max: 120 }),
          categoria: texto(fila.categoria, 'categoria', { max: 60 }),
          editorial: fila.editorial ? texto(fila.editorial, 'editorial', { max: 100 }) : null,
          anio: fila.anio_publicacion ? entero(fila.anio_publicacion, 'anio_publicacion', { min: 1000, max: 2100 }) : null,
          ejemplares: fila.ejemplares_disponibles
            ? entero(fila.ejemplares_disponibles, 'ejemplares_disponibles', { min: 1, max: 100 })
            : 1,
        };
        const existente = await cliente.query('SELECT 1 FROM libros WHERE isbn = $1', [datos.isbn]);
        if (existente.rowCount > 0) throw new ErrorApi(409, 'Ya existe un libro con ese ISBN');
        const autor = await idAutor(cliente, datos.autor);
        const categoria = await idCategoria(cliente, datos.categoria);
        await cliente.query(
          `INSERT INTO libros (isbn, id_categoria, id_autor, titulo, editorial, anio_publicacion)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [datos.isbn, categoria, autor, datos.titulo, datos.editorial, datos.anio],
        );
        await cliente.query(
          'INSERT INTO ejemplares (isbn, id_ejemplar) SELECT $1, g FROM generate_series(1, $2::int) AS g',
          [datos.isbn, datos.ejemplares],
        );
        cargados++;
      } catch (err) {
        rechazados.push({
          linea: i + 2,
          isbn: fila.isbn || null,
          motivo: err instanceof ErrorApi ? err.message : (err.constraint ? 'Datos duplicados o formato inválido' : 'Fila inválida'),
        });
      }
    }
    return { cargados, rechazados };
  });

  res.status(resultado.rechazados.length ? 207 : 201).json(resultado);
});

/**
 * @openapi
 * /libros/{isbn}:
 *   put:
 *     tags: [Libros]
 *     summary: Editar un libro
 *     description: Solo bibliotecario. Reemplaza título, autor, categoría, editorial y año. Con `activo` se puede reactivar.
 *     parameters: [ { $ref: '#/components/parameters/Isbn' } ]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [titulo, autor, categoria]
 *             properties:
 *               titulo: { type: string, example: Cien años de soledad }
 *               autor: { type: string, example: Gabriel García Márquez }
 *               categoria: { type: string, example: Novela }
 *               editorial: { type: string, example: Sudamericana }
 *               anio_publicacion: { type: integer, example: 1967 }
 *               activo: { type: boolean, example: true }
 *     responses:
 *       200:
 *         description: Libro actualizado
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Libro' } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLibros.put('/libros/:isbn', requiere('bibliotecario'), async (req, res) => {
  const b = req.body ?? {};
  const titulo = texto(b.titulo, 'titulo', { max: 200 });
  const autor = texto(b.autor, 'autor', { max: 120 });
  const categoria = texto(b.categoria, 'categoria', { max: 60 });
  const editorial = texto(b.editorial, 'editorial', { requerido: false, max: 100 });
  const anio = entero(b.anio_publicacion, 'anio_publicacion', { requerido: false, min: 1000, max: 2100 });
  const activo = booleano(b.activo, 'activo', { requerido: false });

  const libro = await enTransaccion(req.db, async (cliente) => {
    const idA = await idAutor(cliente, autor);
    const idC = await idCategoria(cliente, categoria);
    const { rowCount } = await cliente.query(
      `UPDATE libros
       SET titulo = $2, id_autor = $3, id_categoria = $4, editorial = $5, anio_publicacion = $6
       WHERE isbn = $1`,
      [req.params.isbn, titulo, idA, idC, editorial, anio],
    );
    if (rowCount === 0) throw new ErrorApi(404, 'No existe un libro con ese ISBN');
    if (activo !== null) {
      await cliente.query('UPDATE libros SET libro_activo = $2 WHERE isbn = $1', [req.params.isbn, activo]);
    }
    return buscarLibro(cliente, req.params.isbn);
  });
  res.json(libro);
});

/**
 * @openapi
 * /libros/{isbn}:
 *   delete:
 *     tags: [Libros]
 *     summary: Dar de baja un libro
 *     description: |
 *       Solo bibliotecario. **No borra**: hace `UPDATE libros SET libro_activo = false` para conservar el historial
 *       de préstamos. No se permite si el libro tiene ejemplares prestados.
 *     parameters: [ { $ref: '#/components/parameters/Isbn' } ]
 *     responses:
 *       204: { description: Libro dado de baja }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 *       422: { $ref: '#/components/responses/ReglaNegocio' }
 */
rutasLibros.delete('/libros/:isbn', requiere('bibliotecario'), async (req, res) => {
  const { rows } = await req.db.query(
    'SELECT count(*)::int AS abiertos FROM prestamos WHERE isbn = $1 AND fecha_devolucion IS NULL',
    [req.params.isbn],
  );
  if (rows[0].abiertos > 0) {
    throw new ErrorApi(422, 'No se puede dar de baja: el libro tiene ejemplares prestados');
  }
  const { rowCount } = await req.db.query('UPDATE libros SET libro_activo = false WHERE isbn = $1', [req.params.isbn]);
  if (rowCount === 0) throw new ErrorApi(404, 'No existe un libro con ese ISBN');
  res.status(204).end();
});

/**
 * @openapi
 * /libros/{isbn}/ejemplares:
 *   post:
 *     tags: [Libros]
 *     summary: Agregar ejemplares a un libro
 *     description: Solo bibliotecario. Numera los nuevos ejemplares a continuación de los existentes.
 *     parameters: [ { $ref: '#/components/parameters/Isbn' } ]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [cantidad], properties: { cantidad: { type: integer, example: 2 } } }
 *     responses:
 *       201:
 *         description: Ejemplares creados
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Libro' } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasLibros.post('/libros/:isbn/ejemplares', requiere('bibliotecario'), async (req, res) => {
  const cantidad = entero(req.body?.cantidad, 'cantidad', { min: 1, max: 100 });
  const libro = await enTransaccion(req.db, async (cliente) => {
    const { rows } = await cliente.query('SELECT 1 FROM libros WHERE isbn = $1', [req.params.isbn]);
    if (rows.length === 0) throw new ErrorApi(404, 'No existe un libro con ese ISBN');
    const maximo = await cliente.query('SELECT max(id_ejemplar) AS ultimo FROM ejemplares WHERE isbn = $1', [req.params.isbn]);
    const ultimo = maximo.rows[0].ultimo ?? 0; // sin ejemplares, max() devuelve NULL
    await cliente.query(
      'INSERT INTO ejemplares (isbn, id_ejemplar) SELECT $1, g FROM generate_series($2::int, $3::int) AS g',
      [req.params.isbn, ultimo + 1, ultimo + cantidad],
    );
    return buscarLibro(cliente, req.params.isbn);
  });
  res.status(201).location(`/libros/${libro.isbn}`).json(libro);
});

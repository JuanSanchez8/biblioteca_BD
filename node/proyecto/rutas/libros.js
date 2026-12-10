import { Router } from "express";
import { pools } from "../config/pools.js";
import {
  verificarToken,
  permitirPerfiles
} from "../middleware/autenticacion.js";

const router = Router();

const consultaLibros = `
  SELECT
    l.isbn,
    l.titulo,
    l.editorial,
    l.anio_publicacion,
    l.libro_activo,
    l.id_autor,
    a.nombre_autor,
    l.id_categoria,
    c.genero
  FROM biblioteca.libros l
  INNER JOIN biblioteca.autor a
    ON a.id_autor = l.id_autor
  INNER JOIN biblioteca.categorias c
    ON c.id_categoria = l.id_categoria
`;

function validarDatosLibro(datos) {
  const {
    isbn,
    id_autor,
    id_categoria,
    titulo,
    editorial,
    anio_publicacion
  } = datos ?? {};

  if (
    typeof isbn !== "string" ||
    !/^[0-9]{10}([0-9]{3})?$/.test(isbn)
  ) {
    return "El ISBN debe contener 10 o 13 dígitos.";
  }

  if (!Number.isInteger(id_autor) || id_autor <= 0) {
    return "id_autor debe ser un entero positivo.";
  }

  if (!Number.isInteger(id_categoria) || id_categoria <= 0) {
    return "id_categoria debe ser un entero positivo.";
  }

  if (
    typeof titulo !== "string" ||
    !titulo.trim() ||
    titulo.length > 200
  ) {
    return "El título es obligatorio y admite máximo 200 caracteres.";
  }

  if (
    editorial !== undefined &&
    editorial !== null &&
    (typeof editorial !== "string" || editorial.length > 100)
  ) {
    return "La editorial admite máximo 100 caracteres.";
  }

  if (
    anio_publicacion !== undefined &&
    anio_publicacion !== null &&
    (!Number.isInteger(anio_publicacion) ||
      anio_publicacion < 1000 ||
      anio_publicacion > 2100)
  ) {
    return "El año de publicación debe estar entre 1000 y 2100.";
  }

  return null;
}

function responderErrorBD(error, res) {
  if (error.code === "23505") {
    return res.status(409).json({
      error: "Ya existe un registro con ese ISBN."
    });
  }

  if (error.code === "23503") {
    return res.status(400).json({
      error: "El autor o la categoría indicados no existen."
    });
  }

  if (["23514", "22001", "22P02"].includes(error.code)) {
    return res.status(400).json({
      error: "Los datos proporcionados no cumplen las restricciones de la base de datos."
    });
  }

  console.error("Error en operaciones de libros:", error.message);

  return res.status(500).json({
    error: "Error interno al procesar la operación de libros."
  });
}

// Consultar todos los libros.
router.get(
  "/",
  verificarToken,
  permitirPerfiles("lector", "bibliotecario"),
  async (req, res) => {
    try {
      const resultado = await pools.lector.query(
        `${consultaLibros} ORDER BY l.titulo`
      );

      return res.status(200).json({
        total: resultado.rowCount,
        libros: resultado.rows
      });
    } catch (error) {
      return responderErrorBD(error, res);
    }
  }
);

// Consultar un libro por ISBN.
router.get(
  "/:isbn",
  verificarToken,
  permitirPerfiles("lector", "bibliotecario"),
  async (req, res) => {
    try {
      const resultado = await pools.lector.query(
        `${consultaLibros} WHERE l.isbn = $1`,
        [req.params.isbn]
      );

      if (resultado.rowCount === 0) {
        return res.status(404).json({
          error: "No se encontró el libro solicitado."
        });
      }

      return res.status(200).json(resultado.rows[0]);
    } catch (error) {
      return responderErrorBD(error, res);
    }
  }
);

// Registrar un libro.
router.post(
  "/",
  verificarToken,
  permitirPerfiles("bibliotecario"),
  async (req, res) => {
    const errorValidacion = validarDatosLibro(req.body);

    if (errorValidacion) {
      return res.status(400).json({ error: errorValidacion });
    }

    const {
      isbn,
      id_autor,
      id_categoria,
      titulo,
      editorial = null,
      anio_publicacion = null
    } = req.body;

    try {
      await pools.bibliotecario.query(
        `INSERT INTO biblioteca.libros
          (isbn, id_categoria, id_autor, titulo, editorial, anio_publicacion)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          isbn,
          id_categoria,
          id_autor,
          titulo.trim(),
          editorial,
          anio_publicacion
        ]
      );

      const resultado = await pools.bibliotecario.query(
        `${consultaLibros} WHERE l.isbn = $1`,
        [isbn]
      );

      return res.status(201).json({
        mensaje: "Libro registrado correctamente.",
        libro: resultado.rows[0]
      });
    } catch (error) {
      return responderErrorBD(error, res);
    }
  }
);

// Actualizar un libro.
router.put(
  "/:isbn",
  verificarToken,
  permitirPerfiles("bibliotecario"),
  async (req, res) => {
    const errorValidacion = validarDatosLibro({
      ...req.body,
      isbn: req.params.isbn
    });

    if (errorValidacion) {
      return res.status(400).json({ error: errorValidacion });
    }

    const {
      id_autor,
      id_categoria,
      titulo,
      editorial = null,
      anio_publicacion = null
    } = req.body;

    try {
      const actualizacion = await pools.bibliotecario.query(
        `UPDATE biblioteca.libros
         SET id_categoria = $1,
             id_autor = $2,
             titulo = $3,
             editorial = $4,
             anio_publicacion = $5
         WHERE isbn = $6
           AND libro_activo = TRUE
         RETURNING isbn`,
        [
          id_categoria,
          id_autor,
          titulo.trim(),
          editorial,
          anio_publicacion,
          req.params.isbn
        ]
      );

      if (actualizacion.rowCount === 0) {
        return res.status(404).json({
          error: "No se encontró un libro activo con ese ISBN."
        });
      }

      const resultado = await pools.bibliotecario.query(
        `${consultaLibros} WHERE l.isbn = $1`,
        [req.params.isbn]
      );

      return res.status(200).json({
        mensaje: "Libro actualizado correctamente.",
        libro: resultado.rows[0]
      });
    } catch (error) {
      return responderErrorBD(error, res);
    }
  }
);

// Desactivar un libro (eliminación lógica).
router.delete(
  "/:isbn",
  verificarToken,
  permitirPerfiles("bibliotecario"),
  async (req, res) => {
    try {
      const resultado = await pools.bibliotecario.query(
        `UPDATE biblioteca.libros
         SET libro_activo = FALSE
         WHERE isbn = $1
           AND libro_activo = TRUE
         RETURNING isbn, titulo`,
        [req.params.isbn]
      );

      if (resultado.rowCount === 0) {
        return res.status(404).json({
          error: "No se encontró un libro activo con ese ISBN."
        });
      }

      return res.status(200).json({
        mensaje: "Libro desactivado correctamente.",
        libro: resultado.rows[0]
      });
    } catch (error) {
      return responderErrorBD(error, res);
    }
  }
);

export default router;

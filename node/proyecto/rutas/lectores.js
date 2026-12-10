import { Router } from "express";
import { pools } from "../config/pools.js";
import {
  verificarToken,
  permitirPerfiles
} from "../middleware/autenticacion.js";

const router = Router();

// Consultar lectores activos.
router.get(
  "/",
  verificarToken,
  permitirPerfiles("bibliotecario"),
  async (req, res) => {
    try {
      const resultado = await pools.bibliotecario.query(
        `SELECT
           id_usuario,
           documento,
           nombres,
           apellidos,
           correo,
           telefono,
           usuario_activo
         FROM biblioteca.usuarios
         WHERE rol = 'lector'
           AND usuario_activo = TRUE
         ORDER BY apellidos, nombres`
      );

      return res.status(200).json({
        total: resultado.rowCount,
        lectores: resultado.rows
      });
    } catch (error) {
      console.error("Error al consultar lectores:", error.message);

      return res.status(500).json({
        error: "Error interno al consultar los lectores."
      });
    }
  }
);

// Consultar el historial de préstamos de un lector.
router.get(
  "/:id/prestamos",
  verificarToken,
  permitirPerfiles("lector", "bibliotecario"),
  async (req, res) => {
    const idLector = Number(req.params.id);

    if (!Number.isSafeInteger(idLector) || idLector <= 0) {
      return res.status(400).json({
        error: "El identificador del lector debe ser un entero positivo."
      });
    }

    // Un lector solamente puede consultar sus propios préstamos.
    if (
      req.usuario.perfil === "lector" &&
      req.usuario.id_usuario !== idLector
    ) {
      return res.status(403).json({
        error: "No tienes permiso para consultar los préstamos de otro lector."
      });
    }

    const pool =
      req.usuario.perfil === "bibliotecario"
        ? pools.bibliotecario
        : pools.lector;

    try {
      const resultado = await pool.query(
        "SELECT * FROM biblioteca.prestamos_de($1)",
        [idLector]
      );

      return res.status(200).json({
        id_lector: idLector,
        total: resultado.rowCount,
        prestamos: resultado.rows
      });
    } catch (error) {
      console.error("Error al consultar préstamos del lector:", error.message);

      return res.status(500).json({
        error: "Error interno al consultar el historial de préstamos."
      });
    }
  }
);

export default router;

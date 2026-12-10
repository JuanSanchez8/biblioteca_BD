import { Router } from "express";
import { autenticar } from "../servicios/autenticacion.js";

const router = Router();

/**
 * @openapi
 * /login:
 *   post:
 *     summary: Iniciar sesión
 *     tags:
 *       - Autenticación
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - usuario
 *               - contrasena
 *             properties:
 *               usuario:
 *                 type: string
 *               contrasena:
 *                 type: string
 *     responses:
 *       200:
 *         description: Inicio de sesión exitoso.
 *       400:
 *         description: Datos incompletos.
 *       401:
 *         description: Credenciales incorrectas.
 */
router.post("/login", async (req, res, next) => {
  try {
    const { usuario, contrasena } = req.body ?? {};

    if (!usuario || !contrasena) {
      return res.status(400).json({
        error: "Debe proporcionar usuario y contraseña."
      });
    }

    const resultado = await autenticar(usuario, contrasena);

    if (!resultado) {
      return res.status(401).json({
        error: "Usuario o contraseña incorrectos."
      });
    }

    return res.status(200).json({
      mensaje: "Inicio de sesión exitoso.",
      token: resultado.token,
      usuario: resultado.sesion
    });

  } catch (error) {
    next(error);
  }
});

export default router;

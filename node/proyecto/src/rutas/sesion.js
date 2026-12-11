// Login, logout y datos de la sesión actual.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pools } from '../db.js';
import { crearSesion, cerrarSesion, requiere, PERFILES } from '../auth.js';
import { ErrorApi, texto } from '../errores.js';

export const rutasSesion = Router();

/**
 * @openapi
 * /login:
 *   post:
 *     tags: [Sesión]
 *     summary: Iniciar sesión
 *     description: |
 *       Usa el rol `bib_login`, que solo puede ejecutar `cuenta_para_login` (SECURITY DEFINER) para leer el hash.
 *       Compara la contraseña con `bcrypt.compare`. Si el usuario no existe, la contraseña no coincide o la
 *       cuenta está inactiva, responde el **mismo** 401 (no revela qué usuarios existen).
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [usuario, contrasena]
 *             properties:
 *               usuario: { type: string, example: bibliotecario }
 *               contrasena: { type: string, example: biblioteca2026 }
 *     responses:
 *       200:
 *         description: Sesión iniciada
 *         content:
 *           application/json:
 *             example: { token: 3f9a2c1e-…, perfil: bibliotecario, usuario: bibliotecario, id_usuario: 21 }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 */
rutasSesion.post('/login', async (req, res) => {
  const usuario = texto(req.body?.usuario, 'usuario', { max: 40 });
  const contrasena = texto(req.body?.contrasena, 'contrasena', { max: 72 });

  const { rows } = await pools.autenticador.query(
    'SELECT id_usuario, usuario, hash, perfil, documento, activa FROM cuenta_para_login($1)',
    [usuario],
  );
  const cuenta = rows[0];
  const valida = cuenta && cuenta.activa && (await bcrypt.compare(contrasena, cuenta.hash));
  if (!valida) {
    throw new ErrorApi(401, 'Usuario o contraseña incorrectos');
  }

  const datos = {
    id_usuario: cuenta.id_usuario,
    usuario: cuenta.usuario,
    perfil: cuenta.perfil,
    documento: cuenta.documento,
  };
  const token = crearSesion(datos);
  res.json({ token, ...datos });
});

/**
 * @openapi
 * /sesion:
 *   get:
 *     tags: [Sesión]
 *     summary: Datos de la sesión actual
 *     responses:
 *       200:
 *         description: Usuario y perfil de la sesión
 *         content:
 *           application/json:
 *             example: { id_usuario: 21, usuario: bibliotecario, perfil: bibliotecario, documento: '9000000001' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 */
rutasSesion.get('/sesion', requiere(...PERFILES), (req, res) => {
  const { id_usuario, usuario, perfil, documento } = req.sesion;
  res.json({ id_usuario, usuario, perfil, documento });
});

/**
 * @openapi
 * /logout:
 *   post:
 *     tags: [Sesión]
 *     summary: Cerrar sesión
 *     description: Borra el token de la memoria del servidor.
 *     responses:
 *       204: { description: Sesión cerrada }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 */
rutasSesion.post('/logout', requiere(...PERFILES), (req, res) => {
  cerrarSesion(req.token);
  res.status(204).end();
});

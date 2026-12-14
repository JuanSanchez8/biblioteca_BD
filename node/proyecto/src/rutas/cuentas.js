// Cuentas: solo administrador. Puede listar cuentas (sin el hash), crear cuentas de
// bibliotecario y activarlas/desactivarlas, a través de las funciones de roles.sql.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requiere } from '../auth.js';
import { ErrorApi, texto, entero, booleano } from '../errores.js';

export const rutasCuentas = Router();

/**
 * @openapi
 * /cuentas:
 *   get:
 *     tags: [Cuentas]
 *     summary: Listar las cuentas de la aplicación
 *     description: Solo administrador. El rol bib_administrador no tiene permiso sobre la columna `hash`.
 *     parameters:
 *       - in: query
 *         name: perfil
 *         schema: { type: string, enum: [lector, bibliotecario, administrador, auditor] }
 *     responses:
 *       200:
 *         description: Cuentas
 *         content: { application/json: { schema: { type: array, items: { $ref: '#/components/schemas/Cuenta' } } } }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasCuentas.get('/cuentas', requiere('administrador'), async (req, res) => {
  const perfil = texto(req.query.perfil, 'perfil', { requerido: false, max: 15 });
  const { rows } = await req.db.query(
    perfil
      ? 'SELECT * FROM listar_cuentas_bibliotecario() WHERE perfil = $1'
      : 'SELECT * FROM listar_cuentas_bibliotecario()',
    perfil ? [perfil] : [],
  );
  res.json(rows);
});

/**
 * @openapi
 * /cuentas:
 *   post:
 *     tags: [Cuentas]
 *     summary: Crear una cuenta de bibliotecario
 *     description: |
 *       Solo administrador. La contraseña se convierte en hash **bcrypt con salt** en la API; a la base solo
 *       llega el hash. Usa la función `crear_cuenta_bibliotecario`, que crea el usuario y la cuenta.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [usuario, contrasena, documento, nombres, apellidos, correo]
 *             properties:
 *               usuario: { type: string, example: marta }
 *               contrasena: { type: string, example: clave-segura-1, description: Mínimo 8 caracteres }
 *               documento: { type: string, example: '9100000001' }
 *               nombres: { type: string, example: Marta }
 *               apellidos: { type: string, example: Gómez }
 *               correo: { type: string, example: marta.gomez@biblioteca.edu.co }
 *               telefono: { type: string, example: '3009876543' }
 *     responses:
 *       201:
 *         description: Cuenta creada
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Cuenta' } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       409: { $ref: '#/components/responses/Conflicto' }
 */
rutasCuentas.post('/cuentas', requiere('administrador'), async (req, res) => {
  const b = req.body ?? {};
  const usuario = texto(b.usuario, 'usuario', { max: 40 });
  const contrasena = texto(b.contrasena, 'contrasena', { max: 72 });
  if (contrasena.length < 8) throw new ErrorApi(400, 'La contraseña debe tener al menos 8 caracteres');
  const hash = await bcrypt.hash(contrasena, 10);

  const { rows } = await req.db.query(
    'SELECT * FROM crear_cuenta_bibliotecario($1, $2, $3, $4, $5, $6, $7, $8)',
    [
      usuario,
      hash,
      texto(b.documento, 'documento', { max: 20 }),
      texto(b.nombres, 'nombres', { max: 80 }),
      texto(b.apellidos, 'apellidos', { max: 80 }),
      texto(b.correo, 'correo', { max: 120 }),
      texto(b.telefono, 'telefono', { requerido: false, max: 20 }),
      req.sesion.id_usuario, // el administrador que la crea sale de la sesión
    ],
  );
  res.status(201).location(`/cuentas/${rows[0].id_cuenta}`).json(rows[0]);
});

rutasCuentas.put('/cuentas/:id', requiere('administrador'), async (req, res) => {
  const id = entero(req.params.id, 'id');
  const b = req.body ?? {};
  let hash = null;
  if (b.contrasena !== undefined && b.contrasena !== '') {
    const contrasena = texto(b.contrasena, 'contrasena', { max: 72 });
    if (contrasena.length < 8) throw new ErrorApi(400, 'La contraseña debe tener al menos 8 caracteres');
    hash = await bcrypt.hash(contrasena, 10);
  }

  const { rows } = await req.db.query(
    'SELECT * FROM editar_cuenta_bibliotecario($1, $2, $3, $4, $5, $6, $7, $8)',
    [
      id,
      texto(b.usuario, 'usuario', { max: 40 }),
      hash,
      texto(b.documento, 'documento', { max: 20 }),
      texto(b.nombres, 'nombres', { max: 80 }),
      texto(b.apellidos, 'apellidos', { max: 80 }),
      texto(b.correo, 'correo', { max: 120 }),
      b.telefono ? texto(b.telefono, 'telefono', { max: 20 }) : null,
    ],
  );
  if (rows.length === 0) throw new ErrorApi(404, 'No existe una cuenta de bibliotecario con ese id');
  res.json(rows[0]);
});

/**
 * @openapi
 * /cuentas/{id}:
 *   patch:
 *     tags: [Cuentas]
 *     summary: Activar o desactivar una cuenta de bibliotecario
 *     description: Solo administrador. Solo aplica a cuentas de perfil bibliotecario.
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { type: object, required: [activa], properties: { activa: { type: boolean, example: false } } }
 *     responses:
 *       200:
 *         description: Cuenta actualizada
 *         content: { application/json: { schema: { $ref: '#/components/schemas/Cuenta' } } }
 *       400: { $ref: '#/components/responses/PeticionInvalida' }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasCuentas.patch('/cuentas/:id', requiere('administrador'), async (req, res) => {
  const id = entero(req.params.id, 'id');
  const activa = booleano(req.body?.activa, 'activa');
  const { rows } = await req.db.query('SELECT * FROM cambiar_estado_cuenta_bibliotecario($1, $2)', [id, activa]);
  if (rows.length === 0) throw new ErrorApi(404, 'No existe una cuenta de bibliotecario con ese id');
  res.json(rows[0]);
});

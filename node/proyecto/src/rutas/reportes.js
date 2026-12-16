// Reportes: solo auditor, que lee VISTAS y no tiene permiso sobre ninguna tabla.
import { Router } from 'express';
import { requiere } from '../auth.js';
import { ErrorApi } from '../errores.js';

export const rutasReportes = Router();

// Lista blanca: el nombre de la vista NO se puede parametrizar con $1,
// así que solo se aceptan estos nombres (S24, sección 5.4).
const REPORTES = {
  'top-libros': { vista: 'top_libros', titulo: 'Los 20 libros más prestados', orden: 'total_prestamos DESC, titulo' },
  'lectores-que-mas-leen': { vista: 'lectores_que_mas_leen', titulo: 'Usuarios que más libros han leído', orden: 'apellidos, nombres' },
  morosos: { vista: 'morosos', titulo: 'Usuarios morosos', orden: 'apellidos, nombres' },
  'avisos-mora': { vista: 'avisos_mora', titulo: 'Notificación de préstamos en mora', orden: 'fecha_vencimiento' },
};

/**
 * @openapi
 * /reportes:
 *   get:
 *     tags: [Reportes]
 *     summary: Listar los reportes disponibles
 *     description: Solo auditor.
 *     responses:
 *       200:
 *         description: Nombres y títulos de los reportes
 *         content:
 *           application/json:
 *             example: [ { nombre: top-libros, titulo: Los 20 libros más prestados } ]
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 */
rutasReportes.get('/reportes', requiere('auditor'), (req, res) => {
  res.json(Object.entries(REPORTES).map(([nombre, r]) => ({ nombre, titulo: r.titulo })));
});

/**
 * @openapi
 * /reportes/{nombre}:
 *   get:
 *     tags: [Reportes]
 *     summary: Consultar un reporte
 *     description: |
 *       Solo auditor (solo lectura). Cada reporte es una vista del esquema:
 *       `top-libros` (top_libros), `lectores-que-mas-leen` (lectores_que_mas_leen),
 *       `morosos` (morosos) y `avisos-mora` (avisos_mora: nombre, correo y teléfono del lector por cada préstamo en mora).
 *     parameters:
 *       - in: path
 *         name: nombre
 *         required: true
 *         schema: { type: string, enum: [top-libros, lectores-que-mas-leen, morosos, avisos-mora] }
 *     responses:
 *       200:
 *         description: Filas del reporte
 *         content: { application/json: { schema: { type: array, items: { type: object } } } }
 *       401: { $ref: '#/components/responses/NoAutenticado' }
 *       403: { $ref: '#/components/responses/Prohibido' }
 *       404: { $ref: '#/components/responses/NoEncontrado' }
 */
rutasReportes.get('/reportes/:nombre', requiere('auditor'), async (req, res) => {
  const reporte = REPORTES[req.params.nombre];
  if (!reporte) throw new ErrorApi(404, 'No existe ese reporte');
  const { rows } = await req.db.query(`SELECT * FROM ${reporte.vista} ORDER BY ${reporte.orden}`);
  res.json(rows);
});

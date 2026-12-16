// Aplicación Express: rutas, documentación y manejo de errores.
import express from 'express';
import { apiReference } from '@scalar/express-api-reference';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { documentoOpenApi } from './openapi.js';
import { manejarError } from './errores.js';
import { rutasSesion } from './rutas/sesion.js';
import { rutasLibros } from './rutas/libros.js';
import { rutasLectores } from './rutas/lectores.js';
import { rutasPrestamos } from './rutas/prestamos.js';
import { rutasReportes } from './rutas/reportes.js';
import { rutasCuentas } from './rutas/cuentas.js';

const aqui = path.dirname(fileURLToPath(import.meta.url));

export const app = express();
app.use(express.json({ limit: '3mb' }));

// GUI (Hito 6): la sirve el mismo servidor en http://localhost:3000/ (sin CORS).
app.use(express.static(path.join(aqui, '..', 'public')));

// Documentación
app.get('/openapi.json', (req, res) => res.json(documentoOpenApi));
app.use('/docs', apiReference({ url: '/openapi.json', pageTitle: 'API Biblioteca' }));

// Rutas de la API
app.use(rutasSesion);
app.use(rutasLibros);
app.use(rutasLectores);
app.use(rutasPrestamos);
app.use(rutasReportes);
app.use(rutasCuentas);

// Cualquier otra ruta: 404 en JSON. Debe ir DESPUÉS de todas las rutas.
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use(manejarError);

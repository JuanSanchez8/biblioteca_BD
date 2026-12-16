// Documento OpenAPI: swagger-jsdoc junta los comentarios @openapi de src/rutas/*.js.
// Se sirve en /openapi.json y la página interactiva (Scalar) en /docs.
import swaggerJsdoc from 'swagger-jsdoc';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const aqui = path.dirname(fileURLToPath(import.meta.url));

const error = (descripcion, ejemplo) => ({
  description: descripcion,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' }, example: { error: ejemplo } } },
});

export const documentoOpenApi = swaggerJsdoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'API Biblioteca',
      version: '1.0.0',
      description:
        'API REST del proyecto integrador de Bases de Datos (Univalle). Cada perfil usa su propio rol de ' +
        'PostgreSQL con privilegios mínimos. Para probar: `POST /login` con una cuenta de prueba, copiar el ' +
        '`token` y pegarlo en *Authentication → Bearer*.\n\nCuentas de prueba (contraseña `biblioteca2026`): ' +
        '`lector`, `bibliotecario`, `admin`, `auditor`.',
    },
    servers: [{ url: '/' }],
    tags: [
      { name: 'Sesión' },
      { name: 'Libros' },
      { name: 'Lectores' },
      { name: 'Préstamos' },
      { name: 'Reportes' },
      { name: 'Cuentas' },
    ],
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } },
      schemas: {
        Error: { type: 'object', properties: { error: { type: 'string' } } },
        Libro: {
          type: 'object',
          properties: {
            isbn: { type: 'string', example: '9780307474728' },
            titulo: { type: 'string', example: 'Cien años de soledad' },
            autor: { type: 'string', example: 'Gabriel García Márquez' },
            categoria: { type: 'string', example: 'Novela' },
            editorial: { type: 'string', nullable: true },
            anio_publicacion: { type: 'integer', nullable: true, example: 1967 },
            activo: { type: 'boolean' },
            ejemplares: { type: 'integer', description: 'Total de ejemplares' },
            disponibles: { type: 'integer', description: 'Ejemplares en estado disponible' },
          },
        },
        LibroEntrada: {
          type: 'object',
          required: ['isbn', 'titulo', 'autor', 'categoria'],
          properties: {
            isbn: { type: 'string', example: '9789580000017' },
            titulo: { type: 'string', example: 'La vorágine' },
            autor: { type: 'string', example: 'José Eustasio Rivera' },
            categoria: { type: 'string', example: 'Novela' },
            editorial: { type: 'string', example: 'Panamericana' },
            anio_publicacion: { type: 'integer', example: 1924 },
            ejemplares: { type: 'integer', example: 2, description: 'Cuántos ejemplares crear (por defecto 1)' },
          },
        },
        Lector: {
          type: 'object',
          properties: {
            id_usuario: { type: 'integer' },
            documento: { type: 'string', example: '1000000001' },
            nombres: { type: 'string' },
            apellidos: { type: 'string' },
            correo: { type: 'string' },
            telefono: { type: 'string', nullable: true },
            activo: { type: 'boolean' },
            en_mora: { type: 'boolean' },
          },
        },
        LectorEntrada: {
          type: 'object',
          required: ['documento', 'nombres', 'apellidos', 'correo'],
          properties: {
            documento: { type: 'string', example: '1100000099' },
            nombres: { type: 'string', example: 'Ana María' },
            apellidos: { type: 'string', example: 'Rojas' },
            correo: { type: 'string', example: 'ana.rojas@correo.com' },
            telefono: { type: 'string', example: '3001234567' },
          },
        },
        Prestamo: {
          type: 'object',
          properties: {
            id_lector: { type: 'integer' },
            documento: { type: 'string' },
            lector: { type: 'string' },
            isbn: { type: 'string' },
            titulo: { type: 'string' },
            id_ejemplar: { type: 'integer' },
            fecha_hora_prestamo: { type: 'string', format: 'date-time' },
            fecha_vencimiento: { type: 'string', format: 'date' },
            fecha_devolucion: { type: 'string', format: 'date', nullable: true },
            en_mora: { type: 'boolean' },
          },
        },
        Cuenta: {
          type: 'object',
          properties: {
            id_cuenta: { type: 'integer' },
            usuario: { type: 'string' },
            perfil: { type: 'string', enum: ['lector', 'bibliotecario', 'administrador', 'auditor'] },
            id_usuario: { type: 'integer' },
            activa: { type: 'boolean' },
          },
        },
      },
      parameters: {
        Isbn: { in: 'path', name: 'isbn', required: true, schema: { type: 'string' }, example: '9780307474728' },
        IdUsuario: { in: 'path', name: 'id', required: true, schema: { type: 'integer' }, example: 1 },
      },
      responses: {
        PeticionInvalida: error('Petición mal formada (falta un dato o tiene un formato inválido)', 'Falta el campo "titulo"'),
        NoAutenticado: error('No hay sesión: falta el token o no es válido', 'Debe iniciar sesión'),
        Prohibido: error('El perfil de la sesión no puede usar esta ruta', 'El perfil lector no puede realizar esta operación'),
        NoEncontrado: error('El recurso no existe', 'No existe un libro con ese ISBN'),
        Conflicto: error('Choca con un dato existente (clave repetida)', 'Ya existe un libro con ese ISBN'),
        ReglaNegocio: error('Bien formada, pero viola una regla de negocio de la base (Hito 4)', 'El lector 3 tiene prestamos en mora'),
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: [path.join(aqui, 'rutas', '*.js')],
});

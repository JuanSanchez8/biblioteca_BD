// Autenticación (quién es) y autorización (qué puede hacer).
// Las sesiones viven en memoria: si el servidor se reinicia hay que volver a iniciar sesión.
import { randomUUID } from 'node:crypto';
import { pools } from './db.js';

// token → { id_usuario, usuario, perfil, documento }
const sesiones = new Map();

export function crearSesion(datos) {
  const token = randomUUID();
  sesiones.set(token, { ...datos, creada: new Date().toISOString() });
  return token;
}

export function cerrarSesion(token) {
  sesiones.delete(token);
}

function leerToken(req) {
  const [tipo, token] = (req.get('authorization') ?? '').split(' ');
  return tipo?.toLowerCase() === 'bearer' && token ? token : null;
}

// Middleware: requiere('bibliotecario'), requiere('lector', 'bibliotecario'), …
//  - 401 si no hay sesión válida
//  - 403 si el perfil de la sesión no está en la lista
//  - si pasa: deja req.sesion y req.db (el pool del rol de ese perfil) y llama a next()
export function requiere(...perfiles) {
  return (req, res, next) => {
    const token = leerToken(req);
    const sesion = token ? sesiones.get(token) : undefined;
    if (!sesion) {
      return res.status(401).json({ error: 'Debe iniciar sesión' });
    }
    if (!perfiles.includes(sesion.perfil)) {
      return res.status(403).json({ error: `El perfil ${sesion.perfil} no puede realizar esta operación` });
    }
    req.token = token;
    req.sesion = sesion;
    req.db = pools[sesion.perfil];
    next();
  };
}

export const PERFILES = ['lector', 'bibliotecario', 'administrador', 'auditor'];

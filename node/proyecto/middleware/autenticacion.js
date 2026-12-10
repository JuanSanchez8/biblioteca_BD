import "dotenv/config";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET no está configurado.");
}

/**
 * Verifica el token JWT enviado por el cliente.
 */
export function verificarToken(req, res, next) {
  const encabezado = req.headers.authorization;

  if (!encabezado || !encabezado.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Se requiere un token de autenticación."
    });
  }

  const token = encabezado.split(" ")[1];

  try {
    const contenido = jwt.verify(token, JWT_SECRET, {
      algorithms: ["HS256"]
    });

    req.usuario = {
      id_usuario: Number(contenido.sub),
      usuario: contenido.usuario,
      perfil: contenido.perfil,
      documento: contenido.documento
    };

    return next();

  } catch (error) {
    return res.status(401).json({
      error: "Token inválido o expirado."
    });
  }
}

/**
 * Comprueba si el perfil tiene permiso para acceder a una ruta.
 */
export function permitirPerfiles(...perfilesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({
        error: "Debe autenticarse primero."
      });
    }

    if (!perfilesPermitidos.includes(req.usuario.perfil)) {
      return res.status(403).json({
        error: "No tiene permisos para realizar esta operación."
      });
    }

    return next();
  };
}

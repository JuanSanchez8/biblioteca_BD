import "dotenv/config";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pools } from "../config/pools.js";

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? "1h";

if (!JWT_SECRET || JWT_SECRET === "CAMBIAR_POR_UN_SECRETO_ALEATORIO_LARGO") {
  throw new Error("JWT_SECRET no está configurado correctamente.");
}

/**
 * Autentica un usuario y genera un token JWT.
 * Retorna null cuando las credenciales no son válidas.
 */
export async function autenticar(usuario, contrasena) {
  if (
    typeof usuario !== "string" ||
    typeof contrasena !== "string" ||
    !usuario.trim() ||
    !contrasena
  ) {
    return null;
  }

  const resultado = await pools.login.query(
    "SELECT * FROM biblioteca.cuenta_para_login($1)",
    [usuario.trim()]
  );

  const cuenta = resultado.rows[0];

  if (!cuenta || !cuenta.activa) {
    return null;
  }

  const contrasenaValida = await bcrypt.compare(
    contrasena,
    cuenta.hash
  );

  if (!contrasenaValida) {
    return null;
  }

  const sesion = {
    id_usuario: cuenta.id_usuario,
    usuario: cuenta.usuario,
    perfil: cuenta.perfil,
    documento: cuenta.documento,
  };

  const token = jwt.sign(
    {
      perfil: sesion.perfil,
      usuario: sesion.usuario,
      documento: sesion.documento,
    },
    JWT_SECRET,
    {
      subject: String(sesion.id_usuario),
      expiresIn: JWT_EXPIRES_IN,
    }
  );

  return { token, sesion };
}

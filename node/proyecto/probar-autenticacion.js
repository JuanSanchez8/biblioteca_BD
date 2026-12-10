import "dotenv/config";
import jwt from "jsonwebtoken";
import { autenticar } from "./servicios/autenticacion.js";
import { pools, cerrarPools } from "./config/pools.js";

try {
  console.log("PRUEBA 1: credenciales correctas");

  const resultado = await autenticar(
    "admin.biblioteca",
    "bdgrupo09"
  );

  console.log("Autenticación:", resultado ? "CORRECTA" : "FALLIDA");

  if (resultado) {
    console.log("Usuario:", resultado.sesion.usuario);
    console.log("Perfil:", resultado.sesion.perfil);

    const contenido = jwt.verify(resultado.token, process.env.JWT_SECRET);

    console.log("Token válido:", true);
    console.log("ID en el token:", contenido.sub);
    console.log("Perfil en el token:", contenido.perfil);
  }

  console.log("\nPRUEBA 2: contraseña incorrecta");

  const rechazo = await autenticar(
    "admin.biblioteca",
    "clave_incorrecta"
  );

  console.log(
    "Credenciales rechazadas:",
    rechazo === null ? "CORRECTO" : "ERROR"
  );

} catch (error) {
  console.error("Error en la prueba:", error.message);
  process.exitCode = 1;
} finally {
  await cerrarPools();
}

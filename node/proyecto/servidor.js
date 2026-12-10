import "dotenv/config";
import express from "express";

import authRouter from "./rutas/auth.js";
import librosRouter from "./rutas/libros.js";
import lectoresRouter from "./rutas/lectores.js";
import { cerrarPools } from "./config/pools.js";

const app = express();
const puerto = Number(process.env.PORT ?? 3000);

app.use(express.json());

// Rutas de la API.
app.use("/", authRouter);
app.use("/libros", librosRouter);
app.use("/lectores", lectoresRouter);

// Ruta para recursos inexistentes.
app.use((req, res) => {
  res.status(404).json({
    error: "La ruta solicitada no existe."
  });
});

// Manejo centralizado de errores.
app.use((error, req, res, next) => {
  console.error("Error en la API:", error.message);

  if (res.headersSent) return next(error);

  if (error instanceof SyntaxError && error.status === 400) {
    return res.status(400).json({
      error: "El cuerpo JSON de la solicitud no es válido."
    });
  }

  return res.status(500).json({
    error: "Error interno del servidor."
  });
});

const servidor = app.listen(puerto, () => {
  console.log(`API Biblioteca escuchando en http://localhost:${puerto}`);
});

let apagando = false;

async function apagar(signal) {
  if (apagando) return;
  apagando = true;

  console.log(`\nRecibida señal ${signal}. Cerrando servidor...`);

  servidor.close(async (error) => {
    try {
      await cerrarPools();

      if (error) {
        console.error("Error al cerrar el servidor:", error.message);
        process.exitCode = 1;
      } else {
        console.log("Servidor detenido correctamente.");
      }
    } catch (errorCierre) {
      console.error("Error cerrando los recursos:", errorCierre.message);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => apagar("SIGINT"));
process.on("SIGTERM", () => apagar("SIGTERM"));



import assert from "node:assert/strict";
import "dotenv/config";
import { autenticar } from "./servicios/autenticacion.js";
import { verificarToken, permitirPerfiles } from "./middleware/autenticacion.js";
import { cerrarPools } from "./config/pools.js";

function crearRespuesta() {
  return {
    codigo: null,
    cuerpo: null,
    status(codigo) {
      this.codigo = codigo;
      return this;
    },
    json(cuerpo) {
      this.cuerpo = cuerpo;
      return this;
    }
  };
}

try {
  // Obtener un token real mediante el servicio de autenticación.
  const resultado = await autenticar(
    "admin.biblioteca",
    "bdgrupo09"
  );

  assert.ok(resultado, "No se pudo autenticar al administrador.");

  console.log("PRUEBA 1: token válido");

  const req1 = {
    headers: {
      authorization: `Bearer ${resultado.token}`
    }
  };

  const res1 = crearRespuesta();
  let continuo1 = false;

  verificarToken(req1, res1, () => {
    continuo1 = true;
  });

  assert.equal(continuo1, true);
  assert.equal(req1.usuario.perfil, "administrador");
  console.log("Token aceptado:", true);
  console.log("Perfil recuperado:", req1.usuario.perfil);

  console.log("\nPRUEBA 2: perfil autorizado");

  let continuo2 = false;

  permitirPerfiles("administrador")(
    req1,
    res1,
    () => {
      continuo2 = true;
    }
  );

  assert.equal(continuo2, true);
  console.log("Acceso permitido:", true);

  console.log("\nPRUEBA 3: perfil no autorizado");

  const res3 = crearRespuesta();

  permitirPerfiles("lector")(
    req1,
    res3,
    () => {}
  );

  assert.equal(res3.codigo, 403);
  console.log("Código HTTP:", res3.codigo);
  console.log("Acceso rechazado:", true);

  console.log("\nPRUEBA 4: petición sin token");

  const req4 = { headers: {} };
  const res4 = crearRespuesta();

  verificarToken(req4, res4, () => {});

  assert.equal(res4.codigo, 401);
  console.log("Código HTTP:", res4.codigo);
  console.log("Petición rechazada:", true);

  console.log("\nTODAS LAS PRUEBAS FINALIZARON CORRECTAMENTE.");

} finally {
  await cerrarPools();
}

import { crearPool } from "../conexion-biblioteca.js";

// Un pool independiente para cada perfil de la API.
export const pools = {
  login: crearPool("login"),
  lector: crearPool("lector"),
  bibliotecario: crearPool("bibliotecario"),
  administrador: crearPool("administrador"),
  auditor: crearPool("auditor"),
};

// Registrar errores inesperados de conexiones inactivas.
for (const [perfil, pool] of Object.entries(pools)) {
  pool.on("error", (error) => {
    console.error(`Error inesperado en el pool ${perfil}:`, error.message);
  });
}

// Cerrar todos los pools al apagar la aplicación.
export async function cerrarPools() {
  await Promise.all(
    Object.values(pools).map((pool) => pool.end())
  );

  console.log("Todos los pools de PostgreSQL fueron cerrados.");
}

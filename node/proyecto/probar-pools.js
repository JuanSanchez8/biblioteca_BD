import { pools, cerrarPools } from "./config/pools.js";

try {
  for (const [perfil, pool] of Object.entries(pools)) {
    const resultado = await pool.query(`
      SELECT
        current_user AS usuario,
        current_schema() AS esquema,
        rolsuper AS superusuario
      FROM pg_roles
      WHERE rolname = current_user;
    `);

    const datos = resultado.rows[0];

    console.log(`\nPerfil: ${perfil}`);
    console.log("Usuario:", datos.usuario);
    console.log("Esquema:", datos.esquema);
    console.log("Superusuario:", datos.superusuario);
    console.log(
      "Estado:",
      datos.esquema === "biblioteca" && !datos.superusuario
        ? "CORRECTO"
        : "REVISAR"
    );
  }
} catch (error) {
  console.error("Error probando los pools:", error.message);
  process.exitCode = 1;
} finally {
  await cerrarPools();
}

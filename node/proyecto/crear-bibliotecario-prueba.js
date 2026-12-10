import "dotenv/config";
import bcrypt from "bcryptjs";
import { pools, cerrarPools } from "./config/pools.js";

async function main() {
  const hash = await bcrypt.hash("Biblio2026*", 12);

  const resultado = await pools.administrador.query(
    `SELECT * FROM biblioteca.crear_cuenta_bibliotecario(
      $1, $2, $3, $4, $5, $6, $7, $8
    )`,
    [
      "bibliotecario.prueba",
      hash,
      "9000000033",
      "Bibliotecario",
      "Prueba",
      "bibliotecario.prueba@prueba.edu.co",
      "3000000033",
      22
    ]
  );

  console.log("Cuenta creada:");
  console.table(resultado.rows);
}

main()
  .catch((error) => {
    console.error("Error:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await cerrarPools();
  });

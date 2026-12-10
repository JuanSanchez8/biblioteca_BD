import pg from "pg";
import bcrypt from "bcryptjs";

const db = new pg.Client({
  host: "postgres",
  port: 5432,
  database: "curso",
  user: "bib_login",
  password: "login2026",
  options: "-c search_path=biblioteca"
});

await db.connect();

try {
  const r = await db.query(
    "SELECT * FROM biblioteca.cuenta_para_login($1)",
    ["admin.biblioteca"]
  );

  const c = r.rows[0];

  console.log("Usuario encontrado:", !!c);
  console.log("Perfil:", c?.perfil);
  console.log("Cuenta activa:", c?.activa);
  console.log(
    "Contraseña válida:",
    c ? await bcrypt.compare("bdgrupo09", c.hash) : false
  );
} finally {
  await db.end();
}

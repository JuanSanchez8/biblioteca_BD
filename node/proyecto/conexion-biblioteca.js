import pg from 'pg';

// Roles propios del proyecto Biblioteca (S26).
// Nunca utilizar el superusuario "curso" desde la API.
const roles = {
  login: ['bib_login', 'login2026'],
  lector: ['bib_lector', 'lector2026'],
  bibliotecario: ['bib_bibliotecario', 'bibliotecario2026'],
  administrador: ['bib_administrador', 'admin2026'],
  auditor: ['bib_auditor', 'auditor2026'],
};

export function crearPool(perfil) {
  const credenciales = roles[perfil];

  if (!credenciales) {
    throw new Error(
      `Perfil desconocido: ${perfil}. Perfiles disponibles: ${Object.keys(roles).join(', ')}`
    );
  }

  const [user, password] = credenciales;

  return new pg.Pool({
    host: process.env.PGHOST ?? 'localhost',
    port: Number(process.env.PGPORT ?? 5432),
    database: process.env.PGDATABASE ?? 'curso',
    user,
    password,
    options: '-c search_path=biblioteca',
  });
}

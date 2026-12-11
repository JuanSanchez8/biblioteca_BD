// Conexión a PostgreSQL: un pool por perfil, cada uno con su rol de roles.sql.
// La API NUNCA se conecta como "curso" (superusuario): verificarPools() lo comprueba al arrancar.
import pg from 'pg';

// Los parámetros de conexión (host, puerto, base) salen de las variables de
// entorno del contenedor (PGHOST, PGPORT, PGDATABASE). El usuario y la clave
// se fijan aquí para que pg no use PGUSER=curso por defecto.
function crearPool(usuario, clave) {
  return new pg.Pool({
    user: usuario,
    password: clave,
    options: '-c search_path=biblioteca',
    max: 5,
  });
}

// Contraseñas de desarrollo (README, sección 8.2). Se pueden cambiar con variables de entorno.
export const pools = {
  autenticador: crearPool('bib_login', process.env.DB_CLAVE_LOGIN ?? 'login2026'),
  lector: crearPool('bib_lector', process.env.DB_CLAVE_LECTOR ?? 'lector2026'),
  bibliotecario: crearPool('bib_bibliotecario', process.env.DB_CLAVE_BIBLIOTECARIO ?? 'bibliotecario2026'),
  administrador: crearPool('bib_administrador', process.env.DB_CLAVE_ADMINISTRADOR ?? 'admin2026'),
  auditor: crearPool('bib_auditor', process.env.DB_CLAVE_AUDITOR ?? 'auditor2026'),
};

// Al arrancar: cada pool se conecta y se verifica que su rol no sea superusuario.
export async function verificarPools() {
  for (const [perfil, pool] of Object.entries(pools)) {
    const { rows } = await pool.query(
      'SELECT current_user AS rol, rolsuper FROM pg_roles WHERE rolname = current_user',
    );
    const { rol, rolsuper } = rows[0];
    if (rolsuper) {
      throw new Error(`El pool "${perfil}" se conecta como superusuario (${rol}). Revise db.js.`);
    }
    console.log(`  pool ${perfil} → rol ${rol} (superusuario: no)`);
  }
}

// Ejecuta fn(cliente) dentro de una transacción con UNA conexión del pool.
export async function enTransaccion(pool, fn) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (err) {
    await cliente.query('ROLLBACK');
    throw err;
  } finally {
    cliente.release();
  }
}

import pg from 'pg';

const roles = [
  ['bib_login', 'login2026'],
  ['bib_lector', 'lector2026'],
  ['bib_bibliotecario', 'bibliotecario2026'],
  ['bib_administrador', 'admin2026'],
  ['bib_auditor', 'auditor2026']
];

for (const [user, password] of roles) {
  const db = new pg.Client({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT),
    database: process.env.PGDATABASE,
    user,
    password
  });

  let conectado = false;

  try {
    await db.connect();
    conectado = true;

    const resultado = await db.query(
      'SELECT current_user, rolsuper FROM pg_roles WHERE rolname = current_user'
    );

    console.log(
      'OK:',
      resultado.rows[0].current_user,
      '| superusuario:',
      resultado.rows[0].rolsuper
    );
  } catch (error) {
    console.log('ERROR:', user, '|', error.message);
  } finally {
    if (conectado) await db.end();
  }
}

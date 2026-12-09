// S24, sección 5.5: la misma búsqueda, ahora detrás de HTTP. Una API de una
// sola ruta.
//
// Uso (desde entorno-docker/):
//   docker compose exec node node servidor.js
// y en el navegador: http://localhost:3000/libros/9780000000007
// (Ctrl+C para detenerlo.)
import express from 'express';
import pg from 'pg';

// Un pool: varias conexiones abiertas que se reutilizan entre peticiones
const pool = new pg.Pool({
  user: 's24_lector',
  password: 'lector2026',
  options: '-c search_path=segura',
});

const app = express();

app.get('/libros/:isbn', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT isbn, titulo, autor, disponibles FROM catalogo WHERE isbn = $1',
    [req.params.isbn]);
  if (rows.length === 0) {
    return res.status(404).json({ error: 'No hay ningún libro con ese ISBN' });
  }
  res.json(rows[0]);
});

const puerto = Number(process.env.PORT ?? 3000);
app.listen(puerto, () => {
  console.log(`Escuchando en http://localhost:${puerto}/libros/9780000000007`);
});

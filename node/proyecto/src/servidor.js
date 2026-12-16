// Punto de entrada: docker compose exec node node src/servidor.js
import { app } from './app.js';
import { verificarPools } from './db.js';

const puerto = Number(process.env.PORT ?? 3000);

console.log('Verificando conexiones a PostgreSQL (un rol por perfil):');
try {
  await verificarPools();
} catch (err) {
  console.error('No se pudo arrancar la API:', err.message);
  process.exit(1);
}

app.listen(puerto, () => {
  console.log(`\nAPI escuchando en http://localhost:${puerto}`);
  console.log(`  GUI:            http://localhost:${puerto}/`);
  console.log(`  Documentación:  http://localhost:${puerto}/docs`);
  console.log(`  OpenAPI (JSON): http://localhost:${puerto}/openapi.json`);
});

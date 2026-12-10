# Matriz de permisos del esquema `biblioteca` (S25)

Esta matriz define los permisos de los cinco roles PostgreSQL de la aplicación.
Los nombres usan el prefijo `bib_` para distinguirlos de los roles de las
prácticas S24 y S25.

## Decisiones

- Los datos de autenticación viven en `biblioteca.cuenta`, separado de
  `biblioteca.usuarios`. Cada cuenta referencia un usuario y su perfil mediante
  `(id_usuario, perfil)`.
- El hash bcrypt nunca se puede consultar directamente con los roles de la
  aplicación. `bib_login` lo obtiene únicamente mediante
  `biblioteca.cuenta_para_login`.
- `bib_administrador` crea y activa/desactiva cuentas de bibliotecarios mediante
  rutinas específicas. No puede crear cuentas de otros perfiles ni leer hashes.
- `bib_bibliotecario` administra libros, ejemplares y lectores. Los préstamos
  solo se registran y devuelven mediante los procedimientos del Hito 4, que se
  ejecutan como `SECURITY DEFINER`.
- Los cuatro reportes son vistas propiedad de `curso`. `bib_auditor` solo puede
  leerlas, no consultar las tablas base.
- `bib_lector` no tiene permisos directos sobre `prestamos`. Puede ejecutar
  `biblioteca.prestamos_de(id_usuario)`. Como todos los lectores comparten el
  mismo rol PostgreSQL, la base no puede identificar cuál lector invocó esa
  función. La API debe tomar el `id_usuario` de la sesión autenticada y nunca
  de la URL o el cuerpo de la petición. Para imponer esta separación también
  dentro de PostgreSQL se necesitaría una identidad de base de datos distinta
  por lector o un contexto de sesión confiable, fuera del alcance de esta
  matriz.
- Los permisos son aditivos: una celda vacía indica que el rol no recibe
  privilegios sobre ese objeto.

## Matriz

| Rol | `usuarios` | `cuenta` | Catálogo: `libros`, `categorias`, `autor`, `ejemplares` | `prestamos` | `rechazo_carga`, `carga.*` | Vistas de reportes | Rutinas |
|---|---|---|---|---|---|---|---|
| `bib_lector` | — | — | `SELECT` | — | — | — | `EXECUTE prestamos_de` |
| `bib_bibliotecario` | `SELECT`; `INSERT` de lectores y `UPDATE` de sus datos/estado, limitados por RLS | — | `SELECT`, `INSERT`, `UPDATE` | `SELECT`; sin `INSERT`/`UPDATE`/`DELETE` | — | — | `EXECUTE registrar_prestamo`, `registrar_devolucion`, `prestamos_de` |
| `bib_administrador` | — | `SELECT` de columnas sin hash; sin escritura directa | — | — | — | — | `EXECUTE crear_cuenta_bibliotecario`, `cambiar_estado_cuenta_bibliotecario` |
| `bib_auditor` | — | — | — | — | — | `SELECT` en `top_libros`, `lectores_que_mas_leen`, `morosos`, `avisos_mora` | — |
| `bib_login` | — | — | — | — | — | — | `EXECUTE cuenta_para_login` |

### Privilegios de columna y detalles

- `bib_bibliotecario` puede leer los datos necesarios de `usuarios`, crear
  lectores y modificar sus datos personales o `usuario_activo`. Una política
  RLS limita sus filas a `rol = 'lector'`; no puede promover usuarios a otro
  perfil.
- `bib_administrador` puede consultar `id_cuenta`, `usuario`, `perfil`,
  `id_usuario` y `activa` en `cuenta`; no recibe `SELECT(hash)`. La creación y
  activación se hace mediante rutinas que fijan el perfil a `bibliotecario`.
- Ningún rol de la aplicación recibe `DELETE` sobre las tablas de negocio.
  Las bajas se representan mediante el campo de estado correspondiente.
- `bib_bibliotecario` puede consultar préstamos para la operación del mostrador,
  pero las altas y devoluciones están encapsuladas en los procedimientos del
  Hito 4. Los triggers que requieren consultar o actualizar tablas protegidas
  también se ejecutan como `SECURITY DEFINER` con `search_path` fijo.
- El rol `bib_login` no tiene `SELECT` sobre `cuenta` ni sobre `usuarios`; la
  función de autenticación solo devuelve los datos de la cuenta solicitada.
- Ninguno de los roles es superusuario, dueño de las tablas, creador de roles
  ni creador de bases de datos.

## Verificación esperada

- Los reportes se pueden consultar como `bib_auditor`; una consulta directa a
  cualquier tabla de `biblioteca` falla por permisos.
- El login puede ejecutar `cuenta_para_login`, pero no leer `cuenta` ni
  `usuarios` directamente.
- El administrador puede ver los metadatos de cuentas sin hashes y gestionar
  cuentas de bibliotecario mediante las rutinas asignadas.
- El bibliotecario puede registrar y devolver préstamos mediante `CALL`; un
  `INSERT` o `UPDATE` directo sobre `prestamos` falla por permisos.
- Las funciones y procedimientos no quedan ejecutables por `PUBLIC`.

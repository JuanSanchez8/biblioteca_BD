# Proyecto Biblioteca · Bases de Datos (750006C)

Sistema de biblioteca del proyecto integrador. Este repositorio contiene
el entorno Docker, el esquema en PostgreSQL, la carga masiva desde CSV, las consultas de los reportes, la normalización del modelo y la lógica de negocio implementada mediante funciones, procedimientos almacenados y triggers.

***

## Inicio rápido (desde cero)

Requisitos: Docker Desktop abierto. Desde la carpeta del repositorio:

```powershell
# 1. Levantar el entorno (con volumen vacío, postgres/init/ crea esquema, programación, vistas, roles y cuentas)
docker compose up -d

# 2. Importar los datos semilla (32 libros y 20 lectores) y los préstamos de prueba
docker compose exec -T postgres psql -U curso -d curso -f /scripts/S14-carga-libros-biblioteca.sql
docker compose exec -T postgres psql -U curso -d curso -f /scripts/S14-carga-lectores-biblioteca.sql
docker compose exec -T postgres psql -U curso -d curso -f /scripts/datos-prueba.sql

# 3. Cuentas de prueba (otra vez, para enlazar lector2 con el lector semilla)
docker compose exec -T postgres psql -U curso -d curso -f /scripts/cuentas-prueba.sql

# 4. Instalar dependencias y arrancar la API
docker compose restart node
docker compose exec node node src/servidor.js
```

Abrir http://localhost:3000/ (GUI) y http://localhost:3000/docs (documentación OpenAPI).
Cuentas: `lector`, `lector2`, `bibliotecario`, `admin`, `auditor`, todas con la contraseña `biblioteca2026`.

Si la base ya existía con un esquema anterior, recrearla corriendo en orden `01_esquema.sql` a `05_roles.sql`:
`docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/01_esquema.sql` (y así con 02 a 05), y luego los pasos 2 y 3.

En Windows, si el contenedor `node` se reinicia en bucle con `set: illegal option`, el archivo `node/docker-entrypoint.sh` quedó con saltos de línea CRLF: `.gitattributes` lo evita en clones nuevos.

La presentación está en `presentacion_final.pdf`. Detalle de la API en la sección 9 y de la GUI en la sección 10.

## Estructura

```
docker-compose.yml                 Entorno: PostgreSQL 16 + pgAdmin + Node.js + MongoDB
├── pgadmin/
│   └── servers.json                       Conexión PostgreSQL precargada en pgAdmin
├── postgres/
│   ├── init/                               Se ejecuta solo, una vez, cuando la base se crea vacía
│   │   ├── 01_esquema.sql                  Esquema de negocio "biblioteca"
│   │   ├── 02_carga.sql                    Esquema "carga" con las tablas de paso (stg_*)
│   │   ├── 03_programacion.sql
│   │   ├── 04_vistas_reportes.sql
│   │   ├── 05_roles.sql
│   │   └── 06_cuentas_prueba.sql           Cuentas de prueba de la app (Hito 5)
│   └── scripts/                            Dentro del contenedor: /scripts
│       ├── S14-carga-libros-biblioteca.sql
│       ├── S14-carga-lectores-biblioteca.sql
│       ├── datos-prueba.sql                Préstamos de prueba para los reportes (S16)
│       ├── reportes.sql                    Los 4 reportes del proyecto (S16)
│       ├── vistas-reportes.sql             Vistas de reportes de solo lectura
│       ├── roles.sql                       Roles y privilegios mínimos (S25)
│       ├── pruebas-permisos.sql             Pruebas de roles (S25)
│       ├── cuentas-prueba.sql              Una cuenta por perfil, con hash bcrypt (Hito 5)
│       ├── S16-tienda.sql                  Esquema de práctica de la parte A de S16
|       ├── S19-esquemas.sql
|       ├── S20-rendimiento.sql
|       ├── S22-reservas.sql
|       ├── S22-grupo.sql
|       ├── programacion.sql
|       ├── pruebas-programacion.sql
│       └── datos/                          CSV semilla del curso y CSV propios
├── node/
│   └── proyecto/                           Montado en el contenedor node (/usr/src/app)
│       ├── src/                            API REST (Hito 5): app, pools por rol, login, errores, OpenAPI
│       │   └── rutas/                      sesion, libros, lectores, prestamos, reportes, cuentas
│       ├── public/                         GUI web (Hito 6), servida por la misma API
│       ├── pruebas/                        pruebas.http (colección de pruebas del Hito 5)
│       └── s24/                            Programas de práctica de S24 y S25
├── docs/
│   ├── mapeo-y-criterios.md                Mapeo CSV → esquema y criterios de error (S14)
│   └── matriz-permisos.md                  Matriz de roles y permisos (S25)
├── entregas/
│   ├── S16/parte-a.sql                     Las 11 consultas de la parte A de S16
│   ├── S19/
│   ├── S20
│   └── S22/
|       └── evidencias/
|           ├── consistencia-ejemplares.txt
│           ├── funciones-procedimientos.txt
│           ├── pruebas-curso.txt
│           ├── pruebas-inicializacion.txt
│           ├── S22-parte-a.txt
│           └── triggers.txt
├── evidencias/                             Salidas de psql de las cargas y de los reportes
├── verificacion-parte-b.md                  Tabla de verificación de los reportes (S16)
└── README.md
```

---

## 1. Levantar el entorno

Requisitos: tener Docker Desktop abierto.

Desde la carpeta del proyecto, ejecuta:

```
docker compose up -d postgres pgadmin
docker compose logs postgres
```

Para trabajar con el programa Node.js de S24, también inicia el servicio `node`:

```
docker compose up -d postgres pgadmin node
```

El código está en `node/proyecto/`. El contenedor instala las dependencias desde
`package-lock.json` mediante `node/docker-entrypoint.sh`; luego se puede ejecutar
un programa, por ejemplo:

```
docker compose exec postgres psql -U curso -d curso -f /scripts/S24-biblioteca-segura.sql
docker compose exec postgres psql -U curso -d curso -f /scripts/S24-roles-biblioteca.sql
docker compose exec node node buscar.js 9780000000007
```

Para ejecutar la prueba de roles de S25, primero carga `S25-salas.sql` y
`S25-permisos.sql` como indica el laboratorio, y luego ejecuta:

```
docker compose exec node node probar-roles.js
```

`S24-biblioteca-segura.sql` recrea el esquema `segura`; no lo vuelvas a ejecutar
si necesitas conservar los datos de esa práctica.

La primera vez que se levanta el proyecto, si el volumen de PostgreSQL está vacío, PostgreSQL crea la base y ejecuta los scripts de postgres/init/. En los logs deben aparecer `01_esquema.sql` a `05_roles.sql` sin errores.

Si el proyecto ya se había iniciado antes y el volumen conserva la base de datos, PostgreSQL no vuelve a ejecutar esos scripts. En su lugar, aparecerá el mensaje "Skipping initialization".

- **pgAdmin:** http://localhost:5050 (usuario `admin@curso.com`, contraseña `curso`). La conexión `PostgreSQL - Biblioteca` se precarga en una configuración nueva. Si no aparece, registrarla con host `postgres`, puerto `5432`, base `curso` y usuario `curso`; al conectarse, usa la contraseña `curso`.
- **Desde fuera de Docker** (VS Code, DBeaver), PostgreSQL queda en `localhost:5433`.

Los datos de PostgreSQL siguen en el volumen nombrado `pg_curso_data`, así que
actualizar el Compose no cambia ni reinicializa la base existente. Los puertos
se pueden cambiar con `POSTGRES_PORT`, `PGADMIN_PORT` y `NODE_PORT` en un archivo
`.env` junto al Compose; las credenciales se pueden ajustar con
`POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB`. Si cambias estas últimas,
recuerda que solo se aplican al inicializar un volumen de PostgreSQL vacío; no
cambian las credenciales de una base ya creada. Actualiza también
`pgadmin/servers.json` si cambias el usuario o la base.

pgAdmin importa la conexión precargada al crear su configuración inicial. Si
`pgadmin_data` ya existía, conserva su configuración guardada; no borres ese
volumen para forzar la importación.

**Si cambia algo en `postgres/init/`**

Los scripts de esta carpeta se ejecutan automáticamente cuando
PostgreSQL inicializa un volumen de datos vacío, en el siguiente orden:

1. `01_esquema.sql`: creación del esquema de negocio.
2. `02_carga.sql`: creación de las tablas de paso.
3. `03_programacion.sql`: creación de funciones, procedimientos y triggers.
4. `04_vistas_reportes.sql`: creación de las cuatro vistas para auditoría.
5. `05_roles.sql`: creación de roles, rutinas de acceso y privilegios mínimos.

Si la base de datos ya existe, los objetos de programación y los permisos
se pueden instalar o actualizar sin eliminar los datos:

```powershell
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/programacion.sql
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/vistas-reportes.sql
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/roles.sql
```

El archivo `programacion.sql` es repetible y permite actualizar
los objetos de programación sin borrar las tablas de negocio.

`roles.sql` crea `biblioteca.cuenta` si aún no existe y configura los roles y
permisos. No ejecutes `01_esquema.sql` sobre una base existente: ese archivo
recrea el esquema y elimina sus datos. No es necesario eliminar el volumen de
PostgreSQL para instalar la programación del Hito 4 ni los roles de S25.

***

## 2. Cargar libros y lectores desde CSV

Carga los lectores semilla antes de ejecutar `datos-prueba.sql`. El fixture identifica a los cuatro lectores que necesita por documento, así que no depende de los valores generados en `id_usuario`.

```
docker compose exec postgres psql -U curso -d curso -P pager=off -v archivo=/scripts/datos/libros_semilla.csv -f /scripts/S14-carga-libros-biblioteca.sql

docker compose exec postgres psql -U curso -d curso -P pager=off -v archivo=/scripts/datos/libros_semilla_con_errores.csv -f /scripts/S14-carga-libros-biblioteca.sql

docker compose exec postgres psql -U curso -d curso -P pager=off -v archivo=/scripts/datos/libros_prueba_propia_s14.csv -f /scripts/S14-carga-libros-biblioteca.sql

docker compose exec postgres psql -U curso -d curso -P pager=off -v archivo=/scripts/datos/lectores_semilla.csv -f /scripts/S14-carga-lectores-biblioteca.sql

docker compose exec postgres psql -U curso -d curso -P pager=off -v archivo=/scripts/datos/lectores_semilla_con_errores.csv -f /scripts/S14-carga-lectores-biblioteca.sql

docker compose exec postgres psql -U curso -d curso -P pager=off -v archivo=/scripts/datos/lectores_prueba_propia_s14.csv -f /scripts/S14-carga-lectores-biblioteca.sql
```


Ejecute los comandos en el orden indicado. Ejecutelos linea por linea.
Cada comando muestra un resumen con la cantidad de libros o lectores cargados y las filas rechazadas. Los resultados esperados para una base recién inicializada son: libros 32/0, 0/8 y 5/3; lectores 20/0, 0/6 y 5/3.

Los resultados de cada comando apareceran al final de cada ejecucion con el siguiente formato:

```
 x_cargados | filas_rechazadas
------------+------------------
          # |                #
```

Repetir una carga no duplica datos: las filas que ya existen se rechazan.

Las filas rechazadas quedan en la bitácora:

```
docker compose exec postgres psql -U curso -d curso -P pager=off -c "SELECT archivo, linea, motivo FROM biblioteca.rechazo_carga ORDER BY archivo, linea;"
```

Los criterios de validación están en `docs/mapeo-y-criterios.md`.

***

## 3. Datos de prueba y reportes

```
docker compose exec postgres psql -U curso -d curso -P pager=off -f /scripts/datos-prueba.sql
docker compose exec postgres psql -U curso -d curso -P pager=off -f /scripts/reportes.sql
```

`datos-prueba.sql` crea un bibliotecario de prueba si no existe y registra préstamos con fechas relativas a `CURRENT_DATE`, pensados para cubrir los 8 casos de verificación (empates, libro sin préstamos, devolución tarde, vencimiento hoy, mora repetida, lector sin préstamos).

| Reporte | Resultado esperado con los datos de prueba |
|---|---|
| 1. Los 20 libros más prestados | 21 filas (empate en el puesto 20) |
| 2. Lector(es) que más han leído | Mariana Gómez Rojas y Santiago Rodríguez Pérez, 21 cada uno |
| 3. Lectores morosos | 1 fila: Juan David |
| 4. Préstamos en mora | 2 filas: los dos préstamos vencidos de Juan David |

Decisiones: un préstamo está en mora si no se ha devuelto y `fecha_vencimiento < CURRENT_DATE` (vencer hoy todavía no es mora); "libros leídos" son préstamos devueltos; los empates se conservan. El detalle está en `verificacion-parte-b.md`.

## 4. Parte A de S16 (esquema tienda)

```
docker compose exec postgres psql -U curso -d curso -f /scripts/S16-tienda.sql
```

Luego abrir `entregas/S16/parte-a.sql` en el Query Tool de pgAdmin y ejecutarlo.

## 5. S19 (casos y revisión del esquema)

Desde la raíz del proyecto y con PostgreSQL en ejecución, preparar los datos
iniciales de los cuatro casos:

```
docker compose exec postgres psql -U curso -d curso -P pager=off -f /scripts/S19-esquemas.sql
```

Este script borra y recrea únicamente los esquemas `gimnasio`, `farmacia`,
`cursos_libres` y `envios`. Para volver a ejecutar las migraciones, correrlo
primero otra vez.

Después, copiar y ejecutar el archivo de casos con `psql`:

```
docker compose cp .\entregas\S19\casos.sql postgres:/tmp/S19-casos.sql
docker compose exec postgres psql -U curso -d curso -P pager=off -f /tmp/S19-casos.sql
```

`casos.sql` incluye la evidencia, migraciones y verificaciones de los cuatro
casos. La revisión del esquema Biblioteca está en `entregas\S19\parte-b.md`.

## 6. S22 (reservas, procedimientos y triggers)

Con PostgreSQL en ejecución, preparar el esquema de reservas y luego ejecutar
el SQL de la parte A:

```
docker compose exec postgres psql -U curso -d curso -f /scripts/S22-reservas.sql
docker compose exec postgres psql -U curso -d curso -f /scripts/S22-grupo.sql
```

Las respuestas de la parte A están en
[`entregas/S22/respuestas-parte-a.md`](entregas/S22/respuestas-parte-a.md).

## 7. Lógica en la base de datos — Hito 4 (S22)

La lógica de negocio del proyecto Biblioteca se implementa mediante funciones, procedimientos almacenados y triggers de PostgreSQL. Su propósito es centralizar las validaciones, garantizar la integridad de los préstamos y mantener la consistencia de los ejemplares independientemente de la aplicación que acceda a la base de datos.

### 7.1. Objetos implementados

| Objeto | Tipo | Tabla / Evento | Regla o responsabilidad |
|---|---|---|---|
| `lector_en_mora` | Función | `prestamos` | Determina si un lector tiene préstamos abiertos cuya fecha de vencimiento es anterior a la fecha actual. |
| `registrar_prestamo` | Procedimiento | `prestamos` | Registra préstamos válidos, verifica los usuarios, la disponibilidad del ejemplar y la ausencia de mora. |
| `registrar_devolucion` | Procedimiento | `prestamos` | Registra la fecha de devolución y calcula los días de retraso. |
| `validar_prestamo` | Función de trigger | `prestamos` | Ejecuta las validaciones correspondientes a un nuevo préstamo abierto. |
| `actualizar_estado_ejemplar` | Función de trigger | `prestamos`, `ejemplares` | Sincroniza el estado del ejemplar con los préstamos abiertos. |
| `proteger_prestamo` | Función de trigger | `prestamos` | Impide modificar la identidad de un préstamo o reabrir uno devuelto. |
| `validar_estado_ejemplar` | Función de trigger | `ejemplares` | Comprueba la correspondencia entre el estado del ejemplar y sus préstamos abiertos. |
| `prestamo_validar` | Trigger | `prestamos` — BEFORE INSERT | Rechaza préstamos abiertos que incumplen las validaciones establecidas. |
| `prestamo_actualizar_estado` | Trigger | `prestamos` — AFTER INSERT, UPDATE, DELETE | Mantiene actualizado el estado del ejemplar. |
| `prestamo_proteger` | Trigger | `prestamos` — BEFORE UPDATE | Protege la identidad del préstamo e impide su reapertura. |
| `ejemplar_validar_estado` | Trigger | `ejemplares` — BEFORE INSERT, UPDATE OF estado | Rechaza estados incompatibles con la existencia de préstamos abiertos. |

### 7.2. Reglas de negocio implementadas

- El lector y el bibliotecario deben existir, tener el rol correspondiente y estar activos para registrar un nuevo préstamo abierto.
- El lector no debe tener préstamos en mora.
- El libro debe estar activo y el ejemplar debe encontrarse disponible.
- El plazo predeterminado de un préstamo es de 14 días.
- La duración de un préstamo debe ser positiva cuando se registra mediante el procedimiento.
- Un ejemplar no puede tener más de un préstamo abierto simultáneamente.
- Una devolución solo puede registrarse sobre un préstamo abierto.
- Un préstamo devuelto no puede volver a abrirse.
- La identidad de un préstamo existente no puede modificarse.
- El estado `prestado` de un ejemplar debe coincidir con la existencia de un préstamo abierto.

### 7.3. Justificación de los mecanismos utilizados

Los procedimientos almacenados permiten encapsular operaciones completas del negocio, como registrar un préstamo o una devolución. Esto evita repetir la lógica en diferentes aplicaciones y facilita su ejecución mediante la instrucción `CALL`.

Los triggers permiten ejecutar validaciones y actualizaciones automáticamente cuando se modifican las tablas. De esta manera, determinadas reglas se mantienen incluso cuando las operaciones se realizan directamente mediante instrucciones SQL, sin utilizar los procedimientos.

La función `lector_en_mora` centraliza el criterio utilizado para determinar si un lector tiene préstamos vencidos y permite reutilizarlo en las validaciones.

### 7.4. Mantenimiento de la desnormalización del Hito 3

En el Hito 3 se identificó que el estado `prestado` de un ejemplar puede derivarse de la existencia de un préstamo abierto. Sin embargo, se decidió conservar el atributo `estado` en la tabla `ejemplares` para facilitar las consultas de disponibilidad.

Esta redundancia controlada se mantiene mediante el trigger `prestamo_actualizar_estado`:

- Al registrar un préstamo abierto, el ejemplar pasa a `prestado`.
- Al registrar una devolución, el ejemplar vuelve a `disponible` si no existe otro préstamo abierto.
- Al eliminar un préstamo abierto, se libera el ejemplar cuando corresponde.
- Los estados `en_mantenimiento` y `perdido` representan condiciones independientes de los préstamos.

Adicionalmente, el trigger `ejemplar_validar_estado` impide modificar directamente el estado de un ejemplar de manera incompatible con sus préstamos abiertos.

La consulta de consistencia es:

```sql
SELECT e.isbn, e.id_ejemplar, e.estado
FROM biblioteca.ejemplares e
WHERE (e.estado = 'prestado')
IS DISTINCT FROM EXISTS (
    SELECT 1
    FROM biblioteca.prestamos p
    WHERE p.isbn = e.isbn
      AND p.id_ejemplar = e.id_ejemplar
      AND p.fecha_devolucion IS NULL
);
```

El resultado esperado es cero filas.

### 7.5. Instalación de la programación

Desde la raíz del proyecto, con PostgreSQL en ejecución:

```powershell
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/programacion.sql
```

El archivo utiliza `CREATE OR REPLACE` para las funciones y procedimientos, y `DROP TRIGGER IF EXISTS` antes de crear los triggers.

Una copia idéntica se encuentra en `postgres/init/03_programacion.sql`, lo que permite instalar automáticamente la programación al inicializar un volumen vacío.

### 7.6. Carga de datos y ejecución de pruebas

Para una base recién inicializada, primero se deben cargar los lectores y libros semilla:

```powershell
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/S14-carga-lectores-biblioteca.sql

docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/S14-carga-libros-biblioteca.sql
```

Después se generan los préstamos de prueba:

```powershell
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/datos-prueba.sql
```

El archivo `datos-prueba.sql` identifica a los lectores de prueba mediante su documento y obtiene los identificadores correspondientes.

Durante la carga controlada de los préstamos históricos se deshabilita temporalmente el trigger `prestamo_validar`, dentro de una transacción, para generar intencionalmente los casos de mora necesarios para los reportes de S16. El trigger se habilita nuevamente antes del `COMMIT`.

Esta excepción es exclusiva de los datos de prueba y requiere permisos de propietario sobre la tabla. No debe utilizarse para registrar préstamos reales.

Para ejecutar las pruebas automatizadas:

```powershell
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/pruebas-programacion.sql
```

Las pruebas se ejecutan dentro de una transacción que finaliza con `ROLLBACK`, conservando los datos originales.

### 7.7. Casos de prueba

| N.º | Caso de prueba | Resultado |
|---|---|---|
| 1 | Detección de mora | Correcto |
| 2 | Registro de un préstamo válido | Correcto |
| 3 | Registro de una devolución válida | Correcto |
| 4 | Rechazo de un lector moroso | Correcto |
| 5 | Rechazo de un ejemplar ocupado | Correcto |
| 6 | Rechazo de una devolución inexistente | Correcto |
| 7 | Protección de inserciones directas mediante trigger BEFORE | Correcto |
| 8 | Rechazo de la reapertura de un préstamo devuelto | Correcto |
| 9 | Rechazo de estados inconsistentes | Correcto |
| 10 | Cambio válido a estado de mantenimiento | Correcto |
| 11 | Protección de la identidad del préstamo | Correcto |
| 12 | Verificación de consistencia global | Correcto |

### 7.8. Verificación de inicialización independiente

Se creó una base de datos temporal denominada `prueba_init` para verificar que la programación pudiera instalarse desde cero sin afectar la base de datos principal.

Se ejecutaron los tres archivos de inicialización, se cargaron los lectores y libros semilla, se generaron los préstamos de prueba y se ejecutaron las doce pruebas automatizadas.

| Indicador | Base `curso` | Base `prueba_init` |
|---|---:|---:|
| Funciones implementadas | 5 | 5 |
| Procedimientos almacenados | 2 | 2 |
| Triggers implementados | 4 | 4 |
| Pruebas superadas | 12 | 12 |
| Pruebas fallidas | 0 | 0 |
| Préstamos conservados | 64 | 64 |
| Inconsistencias de ejemplares | 0 | 0 |

También se comprobó el funcionamiento con identificadores de usuarios diferentes en ambas bases de datos.

Después de guardar las evidencias, se eliminó la base temporal y se verificó que la base principal conservara sus 64 préstamos.

### 7.9. Evidencias

Las evidencias de ejecución se encuentran en `entregas/S22/evidencias/`:

- [Pruebas en la base principal](entregas/S22/evidencias/pruebas-curso.txt).
- [Pruebas de inicialización independiente](entregas/S22/evidencias/pruebas-inicializacion.txt).
- [Funciones y procedimientos](entregas/S22/evidencias/funciones-procedimientos.txt).
- [Triggers implementados](entregas/S22/evidencias/triggers.txt).
- [Consistencia de ejemplares](entregas/S22/evidencias/consistencia-ejemplares.txt).

### 7.10. Alcance y limitaciones

Las pruebas realizadas verifican el comportamiento funcional de los procedimientos, las funciones y los triggers. No constituyen pruebas exhaustivas de concurrencia.

La implementación no establece un límite máximo de préstamos simultáneos por lector. La restricción de mora y las demás reglas incorporadas deben contrastarse con las reglas de negocio del documento del proyecto integrador.

La desactivación temporal del trigger de validación se utiliza únicamente para generar los datos históricos de prueba.

### 7.11. Conclusión

La implementación del Hito 4 permite trasladar operaciones y validaciones importantes del sistema Biblioteca a la base de datos. Los procedimientos almacenados centralizan el registro de préstamos y devoluciones, mientras que los triggers mantienen la integridad y la consistencia de los ejemplares.

Las doce pruebas automatizadas superadas en dos bases de datos independientes demuestran el funcionamiento de los casos evaluados y la posibilidad de reproducir la instalación sin afectar los datos originales.

## 8. S25 — roles, permisos y respaldo

La [matriz de permisos](docs/matriz-permisos.md) documenta los cinco roles,
las decisiones de acceso y la limitación de identidad individual de lectores
cuando todos usan el mismo rol PostgreSQL.

### 8.1. Instalar o actualizar en una base existente

`postgres/init/` se ejecuta automáticamente solo con un volumen vacío. Para
actualizar la base actual sin borrarla, ejecutar desde PowerShell, en la raíz
del proyecto y en este orden:

```powershell
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/programacion.sql
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/vistas-reportes.sql
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/roles.sql
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/pruebas-permisos.sql
```

La batería crea datos temporales dentro de una transacción, cambia de sesión a
cada rol y termina con `ROLLBACK`. Debe ejecutarse como `curso` (superusuario
del entorno) para poder usar `SET SESSION AUTHORIZATION`; no requiere haber
cargado libros, lectores ni préstamos de prueba.

`roles.sql` se puede ejecutar varias veces. Recrea solo los roles `bib_*` y
sus privilegios; no elimina datos del esquema. La ejecución de `programacion.sql`
debe ir antes de `roles.sql`, porque este último convierte los procedimientos
del Hito 4 y los triggers necesarios a `SECURITY DEFINER`.

### 8.2. Contraseñas de desarrollo

Estas contraseñas solo sirven para el entorno local y no se deben reutilizar en
producción:

| Rol PostgreSQL | Contraseña local |
|---|---|
| `bib_lector` | `lector2026` |
| `bib_bibliotecario` | `bibliotecario2026` |
| `bib_administrador` | `admin2026` |
| `bib_auditor` | `auditor2026` |
| `bib_login` | `login2026` |

La API debe conectarse con el rol del perfil correspondiente, nunca como
`curso`. El rol `bib_login` solo ejecuta `biblioteca.cuenta_para_login`; ningún
rol de la aplicación puede consultar directamente la columna `cuenta.hash`.

### 8.3. Respaldo y restauración del esquema

Desde PowerShell, en la raíz del proyecto, el formato propio conserva objetos,
datos y ACL. La redirección se ejecuta mediante `cmd.exe` para evitar que
PowerShell altere el flujo binario:

```powershell
& $env:ComSpec /c 'docker compose exec -T postgres pg_dump -U curso -d curso -n biblioteca -Fc > biblioteca.dump'
& $env:ComSpec /c 'docker compose exec -T postgres pg_restore -l < biblioteca.dump'
```

Para comprobarlo sin tocar `curso`, restaurar en una base temporal:

```powershell
docker compose exec postgres psql -U curso -d curso -c "CREATE DATABASE copia;"
& $env:ComSpec /c 'docker compose exec -T postgres pg_restore --exit-on-error -U curso -d copia < biblioteca.dump'
docker compose exec postgres psql -U curso -d copia -c "SELECT count(*) FROM biblioteca.usuarios;"
docker compose exec postgres psql -U curso -d curso -c "DROP DATABASE copia;"
```

El respaldo del esquema no incluye los roles globales de PostgreSQL; estos se
recrean con `roles.sql`. `biblioteca.dump` contiene datos y hashes de cuentas,
por lo que está excluido de Git y debe mantenerse local.

### 8.4. Decisión de cuentas para S25

Para la Parte B de S25 se decidió crear la tabla separada
`biblioteca.cuenta`, enlazada con `biblioteca.usuarios` mediante el ID y el
perfil. Los hashes bcrypt no se leen directamente: solo `bib_login` puede
obtenerlos mediante una función `SECURITY DEFINER`. El administrador únicamente
puede crear, activar o desactivar cuentas de bibliotecarios mediante rutinas
específicas; no puede crear cuentas de otros perfiles ni leer hashes.

---

## 9. API REST — Hito 5

API en Node.js (Express 5) dentro del servicio `node` del entorno Docker. Toda
la comunicación entre la GUI y PostgreSQL pasa por aquí: la GUI no tiene
credenciales de la base.

### 9.1. Cómo levantarla

Con una base **nueva** (volumen vacío), `postgres/init/` crea todo solo,
incluidas las cuentas de prueba (`06_cuentas_prueba.sql`). Con una base que
**ya existía**, ejecutar una vez, en este orden:

```powershell
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/roles.sql
docker compose exec -T postgres psql -U curso -d curso -v ON_ERROR_STOP=1 -f /scripts/cuentas-prueba.sql
```

Luego, arrancar la API (el contenedor hace `npm ci` al reiniciarse e instala
`bcryptjs`, `swagger-jsdoc` y Scalar):

```powershell
docker compose up -d
docker compose restart node
docker compose exec node node src/servidor.js      # Ctrl+C para detenerla
```

Al arrancar, la API verifica que **ninguno** de sus cinco pools se conecte
como superusuario y lo muestra en consola:

```
  pool autenticador  → rol bib_login (superusuario: no)
  pool lector        → rol bib_lector (superusuario: no)
  pool bibliotecario → rol bib_bibliotecario (superusuario: no)
  pool administrador → rol bib_administrador (superusuario: no)
  pool auditor       → rol bib_auditor (superusuario: no)
```

| Qué | Dónde |
|---|---|
| GUI | http://localhost:3000/ |
| Documentación interactiva (Scalar) | http://localhost:3000/docs |
| Documento OpenAPI | http://localhost:3000/openapi.json |

### 9.2. Cuentas de prueba

Contraseña de todas: `biblioteca2026` (hash bcrypt con salt propio por cuenta,
en `postgres/scripts/cuentas-prueba.sql`).

| Usuario | Perfil | Notas |
|---|---|---|
| `lector` | lector | Lectora de pruebas, sin préstamos |
| `lector2` | lector | Lector semilla 1000000004, con préstamos en mora (solo si se cargó `lectores_semilla.csv` antes de `cuentas-prueba.sql`) |
| `bibliotecario` | bibliotecario | Bibliotecario de `datos-prueba.sql` (documento 9000000001) |
| `admin` | administrador | Crea y desactiva cuentas de bibliotecario |
| `auditor` | auditor | Solo lectura de reportes |

### 9.3. Endpoints

| Método | Ruta | Perfil | Qué hace en la base | Respuestas |
|---|---|---|---|---|
| POST | `/login` | cualquiera | `cuenta_para_login` (rol `bib_login`) + `bcrypt.compare` | 200, 400, 401 |
| GET | `/sesion` | todos | — (datos de la sesión en memoria) | 200, 401 |
| POST | `/logout` | todos | — (borra el token) | 204, 401 |
| GET | `/libros?q=` | lector, bibliotecario | `SELECT` en `libros`, `autor`, `categorias`, `ejemplares` | 200 |
| GET | `/libros/{isbn}` | lector, bibliotecario | ídem + lista de ejemplares | 200, 404 |
| POST | `/libros` | bibliotecario | `INSERT` en `autor`/`categorias` (si no existen), `libros` y `ejemplares`, en una transacción | 201, 400, 409 |
| PUT | `/libros/{isbn}` | bibliotecario | `UPDATE libros` | 200, 400, 404 |
| DELETE | `/libros/{isbn}` | bibliotecario | `UPDATE libros SET libro_activo = false` (baja, no borrado) | 204, 404, 422 |
| POST | `/libros/{isbn}/ejemplares` | bibliotecario | `INSERT INTO ejemplares` | 201, 400, 404 |
| GET | `/lectores?q=` | bibliotecario | `SELECT` en `usuarios` (RLS: solo lectores) | 200 |
| GET | `/lectores/{id}` | bibliotecario | ídem | 200, 404 |
| GET | `/lectores/{id}/prestamos` | bibliotecario | `prestamos_de(id)` | 200, 404 |
| POST | `/lectores` | bibliotecario | `INSERT INTO usuarios (…, rol = 'lector')` | 201, 400, 409 |
| PUT | `/lectores/{id}` | bibliotecario | `UPDATE usuarios` (columnas permitidas) | 200, 400, 404, 409 |
| DELETE | `/lectores/{id}` | bibliotecario | `UPDATE usuarios SET usuario_activo = false` | 204, 404, 422 |
| GET | `/prestamos?abiertos=&en_mora=&id_lector=` | bibliotecario | `SELECT` en `prestamos` | 200 |
| POST | `/prestamos` | bibliotecario | `CALL registrar_prestamo(…)` con el bibliotecario de la sesión | 201, 400, 404, 422 |
| POST | `/prestamos/{isbn}/{id_ejemplar}/devolucion` | bibliotecario | `CALL registrar_devolucion(…)` del préstamo abierto de ese ejemplar | 200, 400, 404, 422 |
| GET | `/mis-prestamos` | lector | `prestamos_de(id de la sesión)` | 200 |
| GET | `/reportes` | auditor | — (lista de reportes) | 200 |
| GET | `/reportes/{nombre}` | auditor | `SELECT` en la vista `top_libros`, `lectores_que_mas_leen`, `morosos` o `avisos_mora` | 200, 404 |
| GET | `/cuentas` | administrador | `SELECT` en `cuenta` sin la columna `hash` | 200 |
| POST | `/cuentas` | administrador | `bcrypt.hash` + `crear_cuenta_bibliotecario(…)` | 201, 400, 409 |
| PUT | `/cuentas/{id}` | administrador | Edita los datos y, opcionalmente, la contraseña de un bibliotecario | 200, 400, 404, 409 |
| PATCH | `/cuentas/{id}` | administrador | `cambiar_estado_cuenta_bibliotecario(id, activa)` | 200, 400, 404 |
| POST | `/libros/carga-csv` | bibliotecario | Carga libros desde el texto CSV y reporta filas rechazadas | 201, 207, 400 |
| POST | `/lectores/carga-csv` | bibliotecario | Carga lectores desde el texto CSV y reporta filas rechazadas | 201, 207, 400 |

Toda ruta protegida responde **401** sin token válido y **403** si el perfil
no corresponde.

### 9.4. Decisiones de diseño

- **Un pool por perfil** (`src/db.js`): cada perfil consulta con su rol de
  `roles.sql`. Hay dos capas de control: la API decide qué perfil usa cada ruta
  (`requiere(...)` en `src/auth.js`) y la base decide qué puede hacer cada rol.
  Si una ruta se programara mal, la base respondería `permission denied` (403).
- **Login**: el rol `bib_login` solo puede ejecutar `cuenta_para_login`
  (SECURITY DEFINER); ningún perfil lee la columna `hash`. Usuario inexistente,
  contraseña incorrecta y cuenta inactiva responden el **mismo** 401, para no
  revelar qué usuarios existen. El token es un `randomUUID()` guardado en memoria.
- **Datos de la sesión, no del cliente**: el bibliotecario que registra un
  préstamo, el administrador que crea una cuenta y el lector de
  `/mis-prestamos` salen de la sesión, nunca de la URL ni del cuerpo.
- **Consultas parametrizadas** (`$1`, `$2`…) en todas las rutas. El único
  nombre que no se puede parametrizar (la vista de un reporte) se elige de una
  lista blanca.
- **Reglas de negocio en la base**: la API no repite las reglas del Hito 4;
  llama a `registrar_prestamo` / `registrar_devolucion` y traduce sus errores.
- **Bajas**: `DELETE` de libros y lectores inactiva (no borra) para conservar
  el historial, y no se permite con préstamos abiertos (422).
- **Errores** (`src/errores.js`): los SQLSTATE se traducen a HTTP sin mostrar el
  error interno de la base:

| SQLSTATE | Significado | HTTP |
|---|---|---|
| `23505` | clave repetida | 409 |
| `23503` | clave foránea | 409 |
| `23514`, `23502`, `22P02`, `22001`… | `CHECK`, `NOT NULL`, formato | 400 |
| `22023` | parámetro inválido (funciones de cuentas) | 400 |
| `P0001` | `RAISE EXCEPTION` de un procedimiento o trigger | 422 |
| `42501` | permiso denegado | 403 |
| otro | — | 500 (detalle solo en la consola del servidor) |

### 9.5. Pruebas

Colección en `node/proyecto/pruebas/pruebas.http` (extensión **REST Client**
de VS Code, como en S26). Para cada perfil tiene peticiones que deben pasar y
peticiones que deben fallar con 400, 401, 403, 404, 409 o 422. Primero se
ejecutan los cuatro `POST /login` y se copia cada token en las variables del
inicio del archivo.

También se puede probar todo desde `/docs`: hacer `POST /login`, copiar el
`token` y pegarlo en *Authentication → Bearer*.

---

## 10. GUI — Hito 6

Interfaz web en `node/proyecto/public/` (HTML, CSS y JavaScript sin
frameworks), servida por la misma API en http://localhost:3000/. Solo usa
`fetch` hacia la API con `Authorization: Bearer <token>`; no tiene
credenciales de la base. Al iniciar sesión guarda el token y el perfil en
`sessionStorage` y muestra solo las pestañas del perfil (comodidad, no
seguridad: la seguridad está en la API y en los roles de PostgreSQL).

| Perfil | Pestañas |
|---|---|
| lector | Catálogo (búsqueda y disponibilidad) · Mis préstamos (con aviso de mora) |
| bibliotecario | Préstamos (registrar, devolver, listar abiertos/en mora/devueltos) · Libros (registrar, editar, dar de baja, reactivar, agregar ejemplares) · Lectores (registrar, editar, dar de baja, historial) |
| administrador | Cuentas (crear bibliotecario, activar/desactivar) |
| auditor | Reportes (los cuatro; el de mora tiene el botón "Enviar notificación", que no envía nada, como pide el documento del proyecto) |

Los errores de la API (por ejemplo el 422 "El lector … tiene prestamos en
mora") se muestran tal cual en un aviso rojo.

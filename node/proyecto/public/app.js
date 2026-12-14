// GUI de la biblioteca (Hito 6). Solo habla con la API por fetch: no tiene credenciales de la base.
// Mostrar u ocultar pestañas según el perfil es comodidad; la seguridad real está en la API y en la base.

const $ = (sel) => document.querySelector(sel);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fecha = (v) => (v ? String(v).slice(0, 10) : '');
const etiqueta = (si, textoSi = 'Sí', textoNo = 'No') =>
  `<span class="etiqueta ${si ? 'si' : 'no'}">${si ? textoSi : textoNo}</span>`;

let sesion = JSON.parse(sessionStorage.getItem('sesion') ?? 'null');

// ---------- Llamadas a la API ----------
async function api(metodo, ruta, cuerpo) {
  const headers = {};
  if (sesion) headers.Authorization = `Bearer ${sesion.token}`;
  if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(ruta, { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  const datos = r.status === 204 ? null : await r.json().catch(() => null);
  if (r.status === 401 && ruta !== '/login') {
    salir();
    throw new Error('La sesión terminó. Inicie sesión de nuevo.');
  }
  if (!r.ok) throw new Error(datos?.error ?? `Error ${r.status}`);
  return datos;
}

function mostrar(texto, tipo = 'exito') {
  const m = $('#mensaje');
  m.textContent = texto;
  m.className = tipo;
  m.hidden = false;
  clearTimeout(mostrar.t);
  mostrar.t = setTimeout(() => (m.hidden = true), 6000);
}

// Ejecuta una acción y muestra su error (si lo hay) en el banner.
async function intentar(fn) {
  try { await fn(); } catch (e) { mostrar(e.message, 'error'); }
}

function datosForm(form) {
  const d = {};
  for (const [k, v] of new FormData(form)) if (v !== '') d[k] = v;
  return d;
}

// Tabla genérica: columnas = [[clave, título, formateador?]], acciones = (fila) => html
function tabla(filas, columnas, acciones) {
  if (!filas.length) return '<p class="vacio">Sin resultados.</p>';
  const cab = columnas.map(([, t]) => `<th>${esc(t)}</th>`).join('') + (acciones ? '<th></th>' : '');
  const cuerpo = filas
    .map((f, i) => {
      const celdas = columnas.map(([k, , fmt]) => `<td>${fmt ? fmt(f[k], f) : esc(f[k])}</td>`).join('');
      return `<tr data-i="${i}">${celdas}${acciones ? `<td class="acciones">${acciones(f)}</td>` : ''}</tr>`;
    })
    .join('');
  return `<table><thead><tr>${cab}</tr></thead><tbody>${cuerpo}</tbody></table>`;
}

// ---------- Sesión ----------
$('#form-login').addEventListener('submit', (ev) => {
  ev.preventDefault();
  intentar(async () => {
    const d = datosForm(ev.target);
    sesion = await api('POST', '/login', { usuario: d.usuario, contrasena: d.contrasena });
    sessionStorage.setItem('sesion', JSON.stringify(sesion));
    ev.target.reset();
    iniciar();
  }).then(() => {
    if (!sesion) {
      alertaLogin('Usuario o contraseña incorrectos');
    }
  });
});

function alertaLogin(texto) {
  let p = $('#error-login');
  if (!p) {
    p = document.createElement('p');
    p.id = 'error-login';
    p.style.color = '#a61b1b';
    $('#form-login').after(p);
  }
  p.textContent = texto;
}

function salir() {
  if (sesion) fetch('/logout', { method: 'POST', headers: { Authorization: `Bearer ${sesion.token}` } }).catch(() => {});
  sesion = null;
  sessionStorage.removeItem('sesion');
  $('#vista-app').hidden = true;
  $('#usuario-actual').hidden = true;
  $('#vista-login').hidden = false;
}
$('#salir').addEventListener('click', salir);

// ---------- Pestañas por perfil ----------
const PESTANAS = {
  lector: [['Catálogo', vistaCatalogo], ['Mis préstamos', vistaMisPrestamos]],
  bibliotecario: [['Préstamos', vistaPrestamos], ['Libros', vistaCatalogo], ['Lectores', vistaLectores]],
  administrador: [['Cuentas', vistaCuentas]],
  auditor: [['Reportes', vistaReportes]],
};

function iniciar() {
  if (!sesion) return;
  $('#vista-login').hidden = true;
  $('#error-login')?.remove();
  $('#vista-app').hidden = false;
  $('#usuario-actual').hidden = false;
  $('#quien').textContent = `${sesion.usuario} · ${sesion.perfil}`;
  const nav = $('#pestanas');
  nav.innerHTML = '';
  for (const [nombre, vista] of PESTANAS[sesion.perfil]) {
    const b = document.createElement('button');
    b.textContent = nombre;
    b.onclick = () => {
      nav.querySelectorAll('button').forEach((x) => x.classList.remove('activa'));
      b.classList.add('activa');
      $('#mensaje').hidden = true;
      intentar(vista);
    };
    nav.append(b);
  }
  nav.querySelector('button').click();
}

// ---------- Catálogo (lector: consulta · bibliotecario: gestión) ----------
async function vistaCatalogo() {
  const esBib = sesion.perfil === 'bibliotecario';
  $('#contenido').innerHTML = `
    ${esBib ? `
    <div class="tarjeta">
      <h3>Carga masiva de libros desde CSV</h3>
      <form id="form-carga-libros">
        <label>Archivo CSV <input name="archivo" type="file" accept=".csv,text/csv" required></label>
        <button type="submit">Cargar CSV</button>
      </form>
    </div>
    <div class="tarjeta">
      <h3 id="titulo-form-libro">Registrar libro</h3>
      <form id="form-libro">
        <label>ISBN <input name="isbn" required pattern="[0-9]{10}([0-9]{3})?" title="10 o 13 dígitos"></label>
        <label>Título <input name="titulo" required></label>
        <label>Autor <input name="autor" required></label>
        <label>Categoría <input name="categoria" required></label>
        <label>Editorial <input name="editorial"></label>
        <label>Año <input name="anio_publicacion" type="number" min="1000" max="2100"></label>
        <label id="campo-ejemplares">Ejemplares <input name="ejemplares" type="number" min="1" max="100" value="1"></label>
        <button type="submit">Guardar</button>
        <button type="button" class="secundario" id="cancelar-libro" hidden>Cancelar edición</button>
      </form>
    </div>` : ''}
    <div class="tarjeta">
      <form id="buscar-libro">
        <label>Buscar por título, autor, categoría o ISBN <input name="q"></label>
        ${esBib ? '<label><span>Incluir dados de baja</span><input type="checkbox" name="inactivos" style="min-width:auto"></label>' : ''}
        <button type="submit">Buscar</button>
      </form>
      <div id="lista-libros" style="margin-top:1rem"></div>
    </div>`;

  let editando = null;
  const cargar = async () => {
    const d = datosForm($('#buscar-libro'));
    const params = new URLSearchParams();
    if (d.q) params.set('q', d.q);
    if (d.inactivos) params.set('incluir_inactivos', 'true');
    const libros = await api('GET', `/libros?${params}`);
    const columnas = [
      ['isbn', 'ISBN'], ['titulo', 'Título'], ['autor', 'Autor'], ['categoria', 'Categoría'],
      ['anio_publicacion', 'Año'], ['disponibles', 'Disponibles', (v, f) => `${v} de ${f.ejemplares}`],
    ];
    if (esBib) columnas.push(['activo', 'Estado', (v) => (v ? 'Activo' : '<span class="etiqueta inactivo">De baja</span>')]);
    $('#lista-libros').innerHTML = tabla(libros, columnas, esBib && ((f) => `
      <button class="pequeno secundario" data-accion="editar">Editar</button>
      <button class="pequeno secundario" data-accion="ejemplar">+ Ejemplar</button>
      ${f.activo ? '<button class="pequeno peligro" data-accion="baja">Dar de baja</button>'
                 : '<button class="pequeno" data-accion="reactivar">Reactivar</button>'}`));
    $('#lista-libros').onclick = (ev) => {
      const accion = ev.target.dataset.accion;
      if (!accion) return;
      const libro = libros[ev.target.closest('tr').dataset.i];
      intentar(async () => {
        if (accion === 'editar') return prepararEdicion(libro);
        if (accion === 'baja') {
          if (!confirm(`¿Dar de baja "${libro.titulo}"?`)) return;
          await api('DELETE', `/libros/${libro.isbn}`);
          mostrar('Libro dado de baja');
        }
        if (accion === 'reactivar') {
          await api('PUT', `/libros/${libro.isbn}`, { ...libro, activo: true });
          mostrar('Libro reactivado');
        }
        if (accion === 'ejemplar') {
          await api('POST', `/libros/${libro.isbn}/ejemplares`, { cantidad: 1 });
          mostrar('Ejemplar agregado');
        }
        await cargar();
      });
    };
  };

  function prepararEdicion(libro) {
    editando = libro.isbn;
    const f = $('#form-libro');
    for (const k of ['isbn', 'titulo', 'autor', 'categoria', 'editorial', 'anio_publicacion']) f[k].value = libro[k] ?? '';
    f.isbn.disabled = true;
    $('#campo-ejemplares').hidden = true;
    $('#cancelar-libro').hidden = false;
    $('#titulo-form-libro').textContent = `Editar libro ${libro.isbn}`;
    f.scrollIntoView({ behavior: 'smooth' });
  }
  function terminarEdicion() {
    editando = null;
    const f = $('#form-libro');
    f.reset();
    f.isbn.disabled = false;
    $('#campo-ejemplares').hidden = false;
    $('#cancelar-libro').hidden = true;
    $('#titulo-form-libro').textContent = 'Registrar libro';
  }

  if (esBib) {
    $('#form-carga-libros').onsubmit = (ev) => {
      ev.preventDefault();
      intentar(async () => {
        const archivo = ev.target.archivo.files[0];
        if (!archivo) throw new Error('Seleccione un archivo CSV');
        const r = await api('POST', '/libros/carga-csv', { csv: await archivo.text() });
        mostrar(`${r.cargados} libro(s) cargado(s); ${r.rechazados.length} rechazado(s)`);
        ev.target.reset();
        await cargar();
      });
    };
    $('#cancelar-libro').onclick = terminarEdicion;
    $('#form-libro').onsubmit = (ev) => {
      ev.preventDefault();
      intentar(async () => {
        const d = datosForm(ev.target);
        if (d.anio_publicacion) d.anio_publicacion = Number(d.anio_publicacion);
        if (d.ejemplares) d.ejemplares = Number(d.ejemplares);
        if (editando) {
          await api('PUT', `/libros/${editando}`, d);
          mostrar('Libro actualizado');
        } else {
          const libro = await api('POST', '/libros', d);
          mostrar(`Libro "${libro.titulo}" registrado con ${libro.ejemplares} ejemplar(es)`);
        }
        terminarEdicion();
        await cargar();
      });
    };
  }
  $('#buscar-libro').onsubmit = (ev) => { ev.preventDefault(); intentar(cargar); };
  await cargar();
}

// ---------- Mis préstamos (lector) ----------
async function vistaMisPrestamos() {
  const prestamos = await api('GET', '/mis-prestamos');
  const mora = prestamos.filter((p) => p.en_mora).length;
  $('#contenido').innerHTML = `
    <div class="tarjeta">
      <h3>Mis préstamos</h3>
      ${mora ? `<p class="etiqueta si">Tiene ${mora} préstamo(s) en mora: no puede pedir libros nuevos hasta devolverlos.</p>` : ''}
      ${tabla(prestamos, [
        ['titulo', 'Libro'], ['id_ejemplar', 'Ejemplar'], ['fecha_hora_prestamo', 'Prestado', fecha],
        ['fecha_vencimiento', 'Vence', fecha],
        ['fecha_devolucion', 'Devuelto', (v) => (v ? fecha(v) : '<span class="etiqueta inactivo">Pendiente</span>')],
        ['en_mora', 'En mora', (v) => etiqueta(v)],
      ])}
    </div>`;
}

// ---------- Préstamos y devoluciones (bibliotecario) ----------
async function vistaPrestamos() {
  $('#contenido').innerHTML = `
    <div class="dos-columnas">
      <div class="tarjeta">
        <h3>Registrar préstamo</h3>
        <form id="form-prestamo">
          <label>Documento del lector <input name="documento" required></label>
          <label>ISBN <input name="isbn" required></label>
          <label>Ejemplar (opcional) <input name="id_ejemplar" type="number" min="1"></label>
          <label>Días <input name="dias" type="number" min="1" max="90" value="14"></label>
          <button type="submit">Prestar</button>
        </form>
      </div>
      <div class="tarjeta">
        <h3>Registrar devolución</h3>
        <form id="form-devolucion">
          <label>ISBN <input name="isbn" required></label>
          <label>Ejemplar <input name="id_ejemplar" type="number" min="1" required></label>
          <button type="submit">Devolver</button>
        </form>
      </div>
    </div>
    <div class="tarjeta">
      <form id="filtro-prestamos">
        <label>Mostrar
          <select name="filtro">
            <option value="abiertos=true">Abiertos</option>
            <option value="en_mora=true">En mora</option>
            <option value="abiertos=false">Devueltos</option>
            <option value="">Todos</option>
          </select>
        </label>
        <button type="submit">Actualizar</button>
      </form>
      <div id="lista-prestamos" style="margin-top:1rem"></div>
    </div>`;

  const cargar = async () => {
    const filtro = $('#filtro-prestamos').filtro.value;
    const prestamos = await api('GET', `/prestamos?${filtro}`);
    $('#lista-prestamos').innerHTML = tabla(prestamos, [
      ['lector', 'Lector'], ['documento', 'Documento'], ['titulo', 'Libro'], ['isbn', 'ISBN'],
      ['id_ejemplar', 'Ejemplar'], ['fecha_vencimiento', 'Vence', fecha],
      ['fecha_devolucion', 'Devuelto', fecha], ['en_mora', 'En mora', (v) => etiqueta(v)],
    ], (f) => (f.fecha_devolucion ? '' : '<button class="pequeno" data-accion="devolver">Devolver</button>'));
    $('#lista-prestamos').onclick = (ev) => {
      if (ev.target.dataset.accion !== 'devolver') return;
      const p = prestamos[ev.target.closest('tr').dataset.i];
      intentar(async () => { await devolver({ isbn: p.isbn, id_ejemplar: p.id_ejemplar }); await cargar(); });
    };
  };

  async function devolver(d) {
    const r = await api('POST', `/prestamos/${encodeURIComponent(d.isbn)}/${d.id_ejemplar}/devolucion`);
    mostrar(`Devolución registrada: "${r.titulo}" ejemplar ${r.id_ejemplar}` +
      (r.dias_retraso ? ` con ${r.dias_retraso} día(s) de retraso` : ', a tiempo'));
  }

  $('#form-prestamo').onsubmit = (ev) => {
    ev.preventDefault();
    intentar(async () => {
      const d = datosForm(ev.target);
      if (d.id_ejemplar) d.id_ejemplar = Number(d.id_ejemplar);
      if (d.dias) d.dias = Number(d.dias);
      const p = await api('POST', '/prestamos', d);
      mostrar(`Préstamo registrado: "${p.titulo}" (ejemplar ${p.id_ejemplar}) a ${p.lector}, vence el ${fecha(p.fecha_vencimiento)}`);
      ev.target.reset();
      await cargar();
    });
  };
  $('#form-devolucion').onsubmit = (ev) => {
    ev.preventDefault();
    intentar(async () => {
      const d = datosForm(ev.target);
      await devolver({ isbn: d.isbn, id_ejemplar: Number(d.id_ejemplar) });
      ev.target.reset();
      await cargar();
    });
  };
  $('#filtro-prestamos').onsubmit = (ev) => { ev.preventDefault(); intentar(cargar); };
  await cargar();
}

// ---------- Lectores (bibliotecario) ----------
async function vistaLectores() {
  $('#contenido').innerHTML = `
    <div class="tarjeta">
      <h3>Carga masiva de lectores desde CSV</h3>
      <form id="form-carga-lectores">
        <label>Archivo CSV <input name="archivo" type="file" accept=".csv,text/csv" required></label>
        <button type="submit">Cargar CSV</button>
      </form>
    </div>
    <div class="tarjeta">
      <h3 id="titulo-form-lector">Registrar lector</h3>
      <form id="form-lector">
        <label>Documento <input name="documento" required></label>
        <label>Nombres <input name="nombres" required></label>
        <label>Apellidos <input name="apellidos" required></label>
        <label>Correo <input name="correo" type="email" required></label>
        <label>Teléfono <input name="telefono"></label>
        <button type="submit">Guardar</button>
        <button type="button" class="secundario" id="cancelar-lector" hidden>Cancelar edición</button>
      </form>
    </div>
    <div class="tarjeta">
      <form id="buscar-lector">
        <label>Buscar por documento, nombre o correo <input name="q"></label>
        <label><span>Incluir dados de baja</span><input type="checkbox" name="inactivos" style="min-width:auto"></label>
        <button type="submit">Buscar</button>
      </form>
      <div id="lista-lectores" style="margin-top:1rem"></div>
      <div id="historial" style="margin-top:1rem"></div>
    </div>`;

  let editando = null;
  const cargar = async () => {
    const d = datosForm($('#buscar-lector'));
    const params = new URLSearchParams();
    if (d.q) params.set('q', d.q);
    if (d.inactivos) params.set('incluir_inactivos', 'true');
    const lectores = await api('GET', `/lectores?${params}`);
    $('#lista-lectores').innerHTML = tabla(lectores, [
      ['documento', 'Documento'], ['nombres', 'Nombres'], ['apellidos', 'Apellidos'], ['correo', 'Correo'],
      ['telefono', 'Teléfono'], ['prestamos_abiertos', 'Préstamos abiertos'],
      ['en_mora', 'En mora', (v) => etiqueta(v)],
      ['activo', 'Estado', (v) => (v ? 'Activo' : '<span class="etiqueta inactivo">De baja</span>')],
    ], (f) => `
      <button class="pequeno secundario" data-accion="historial">Historial</button>
      <button class="pequeno secundario" data-accion="editar">Editar</button>
      ${f.activo ? '<button class="pequeno peligro" data-accion="baja">Dar de baja</button>'
                 : '<button class="pequeno" data-accion="reactivar">Reactivar</button>'}`);
    $('#lista-lectores').onclick = (ev) => {
      const accion = ev.target.dataset.accion;
      if (!accion) return;
      const l = lectores[ev.target.closest('tr').dataset.i];
      intentar(async () => {
        if (accion === 'historial') {
          const h = await api('GET', `/lectores/${l.id_usuario}/prestamos`);
          $('#historial').innerHTML = `<h3>Historial de ${esc(l.nombres)} ${esc(l.apellidos)}</h3>` + tabla(h, [
            ['titulo', 'Libro'], ['id_ejemplar', 'Ejemplar'], ['fecha_hora_prestamo', 'Prestado', fecha],
            ['fecha_vencimiento', 'Vence', fecha], ['fecha_devolucion', 'Devuelto', fecha],
            ['en_mora', 'En mora', (v) => etiqueta(v)],
          ]);
          return;
        }
        if (accion === 'editar') {
          editando = l.id_usuario;
          const f = $('#form-lector');
          for (const k of ['documento', 'nombres', 'apellidos', 'correo', 'telefono']) f[k].value = l[k] ?? '';
          f.documento.disabled = true;
          $('#cancelar-lector').hidden = false;
          $('#titulo-form-lector').textContent = `Editar lector ${l.documento}`;
          return;
        }
        if (accion === 'baja') {
          if (!confirm(`¿Dar de baja a ${l.nombres} ${l.apellidos}?`)) return;
          await api('DELETE', `/lectores/${l.id_usuario}`);
          mostrar('Lector dado de baja');
        }
        if (accion === 'reactivar') {
          await api('PUT', `/lectores/${l.id_usuario}`, { ...l, activo: true });
          mostrar('Lector reactivado');
        }
        await cargar();
      });
    };
  };

  function terminarEdicion() {
    editando = null;
    const f = $('#form-lector');
    f.reset();
    f.documento.disabled = false;
    $('#cancelar-lector').hidden = true;
    $('#titulo-form-lector').textContent = 'Registrar lector';
  }
  $('#cancelar-lector').onclick = terminarEdicion;
  $('#form-carga-lectores').onsubmit = (ev) => {
    ev.preventDefault();
    intentar(async () => {
      const archivo = ev.target.archivo.files[0];
      if (!archivo) throw new Error('Seleccione un archivo CSV');
      const r = await api('POST', '/lectores/carga-csv', { csv: await archivo.text() });
      mostrar(`${r.cargados} lector(es) cargado(s); ${r.rechazados.length} rechazado(s)`);
      ev.target.reset();
      await cargar();
    });
  };
  $('#form-lector').onsubmit = (ev) => {
    ev.preventDefault();
    intentar(async () => {
      const d = datosForm(ev.target);
      if (editando) {
        await api('PUT', `/lectores/${editando}`, d);
        mostrar('Lector actualizado');
      } else {
        const l = await api('POST', '/lectores', d);
        mostrar(`Lector ${l.nombres} ${l.apellidos} registrado`);
      }
      terminarEdicion();
      await cargar();
    });
  };
  $('#buscar-lector').onsubmit = (ev) => { ev.preventDefault(); intentar(cargar); };
  await cargar();
}

// ---------- Cuentas (administrador) ----------
async function vistaCuentas() {
  $('#contenido').innerHTML = `
    <div class="tarjeta">
      <h3 id="titulo-form-cuenta">Crear cuenta de bibliotecario</h3>
      <form id="form-cuenta">
        <label>Usuario <input name="usuario" required></label>
        <label>Contraseña <input name="contrasena" type="password" minlength="8"></label>
        <label>Documento <input name="documento" required></label>
        <label>Nombres <input name="nombres" required></label>
        <label>Apellidos <input name="apellidos" required></label>
        <label>Correo <input name="correo" type="email" required></label>
        <label>Teléfono <input name="telefono"></label>
        <button type="submit" id="guardar-cuenta">Crear</button>
        <button type="button" class="secundario" id="cancelar-cuenta" hidden>Cancelar edición</button>
      </form>
    </div>
    <div class="tarjeta"><h3>Cuentas</h3><div id="lista-cuentas"></div></div>`;

  let editando = null;
  $('#form-cuenta').contrasena.required = true;
  function terminarEdicion() {
    editando = null;
    const f = $('#form-cuenta');
    f.reset();
    f.contrasena.required = true;
    f.contrasena.placeholder = '';
    $('#titulo-form-cuenta').textContent = 'Crear cuenta de bibliotecario';
    $('#guardar-cuenta').textContent = 'Crear';
    $('#cancelar-cuenta').hidden = true;
  }

  const cargar = async () => {
    const cuentas = await api('GET', '/cuentas');
    $('#lista-cuentas').innerHTML = tabla(cuentas, [
      ['usuario', 'Usuario'], ['perfil', 'Perfil'], ['id_usuario', 'Id usuario'],
      ['activa', 'Estado', (v) => (v ? 'Activa' : '<span class="etiqueta inactivo">Inactiva</span>')],
    ], (c) => (c.perfil !== 'bibliotecario' ? '' : `
      <button class="pequeno secundario" data-accion="editar">Editar</button>
      ${c.activa
        ? '<button class="pequeno peligro" data-accion="estado">Desactivar</button>'
        : '<button class="pequeno" data-accion="estado">Activar</button>'}`));
    $('#lista-cuentas').onclick = (ev) => {
      const accion = ev.target.dataset.accion;
      if (!accion) return;
      const c = cuentas[ev.target.closest('tr').dataset.i];
      intentar(async () => {
        if (accion === 'editar') {
          editando = c.id_cuenta;
          const f = $('#form-cuenta');
          for (const k of ['usuario', 'documento', 'nombres', 'apellidos', 'correo', 'telefono']) f[k].value = c[k] ?? '';
          f.contrasena.required = false;
          f.contrasena.placeholder = 'Dejar vacío para conservar';
          $('#titulo-form-cuenta').textContent = `Editar cuenta ${c.usuario}`;
          $('#guardar-cuenta').textContent = 'Guardar';
          $('#cancelar-cuenta').hidden = false;
          f.scrollIntoView({ behavior: 'smooth' });
          return;
        }
        if (accion === 'estado') {
          await api('PATCH', `/cuentas/${c.id_cuenta}`, { activa: !c.activa });
          mostrar(`Cuenta ${c.usuario} ${c.activa ? 'desactivada' : 'activada'}`);
          await cargar();
        }
      });
    };
  };
  $('#cancelar-cuenta').onclick = terminarEdicion;
  $('#form-cuenta').onsubmit = (ev) => {
    ev.preventDefault();
    intentar(async () => {
      const d = datosForm(ev.target);
      if (editando) {
        const c = await api('PUT', `/cuentas/${editando}`, d);
        mostrar(`Cuenta "${c.usuario}" actualizada`);
        terminarEdicion();
      } else {
        const c = await api('POST', '/cuentas', d);
        mostrar(`Cuenta "${c.usuario}" creada`);
        ev.target.reset();
      }
      await cargar();
    });
  };
  await cargar();
}

// ---------- Reportes (auditor) ----------
async function vistaReportes() {
  const reportes = await api('GET', '/reportes');
  $('#contenido').innerHTML = `
    <div class="tarjeta">
      <nav id="sub-reportes">${reportes.map((r) => `<button data-nombre="${esc(r.nombre)}">${esc(r.titulo)}</button>`).join('')}</nav>
      <div id="reporte"></div>
    </div>`;

  const COLUMNAS = {
    'top-libros': [['isbn', 'ISBN'], ['titulo', 'Título'], ['total_prestamos', 'Préstamos']],
    'lectores-que-mas-leen': [['nombres', 'Nombres'], ['apellidos', 'Apellidos'], ['total_libros_leidos', 'Libros leídos']],
    morosos: [['nombres', 'Nombres'], ['apellidos', 'Apellidos'], ['correo', 'Correo'], ['telefono', 'Teléfono']],
    'avisos-mora': [['nombres', 'Nombres'], ['apellidos', 'Apellidos'], ['correo', 'Correo'], ['telefono', 'Teléfono'],
      ['titulo', 'Libro'], ['fecha_vencimiento', 'Venció', fecha]],
  };

  const sub = $('#sub-reportes');
  sub.onclick = (ev) => {
    const nombre = ev.target.dataset.nombre;
    if (!nombre) return;
    sub.querySelectorAll('button').forEach((b) => b.classList.toggle('activa', b === ev.target));
    intentar(async () => {
      const filas = await api('GET', `/reportes/${nombre}`);
      // "Enviar notificación" no hace nada real: así lo define el documento del proyecto (sección 3.1).
      const acciones = nombre === 'avisos-mora' && (() => '<button class="pequeno" data-accion="notificar">Enviar notificación</button>');
      $('#reporte').innerHTML = tabla(filas, COLUMNAS[nombre], acciones);
      $('#reporte').onclick = (e) => {
        if (e.target.dataset.accion !== 'notificar') return;
        const f = filas[e.target.closest('tr').dataset.i];
        mostrar(`Notificación simulada para ${f.nombres} ${f.apellidos} (${f.correo})`);
      };
    });
  };
  sub.querySelector('button').click();
}

iniciar();

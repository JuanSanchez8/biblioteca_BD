export function leerFilasCsv(texto) {
  const contenido = String(texto ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const filas = [];
  let fila = [];
  let campo = '';
  let entreComillas = false;

  for (let i = 0; i < contenido.length; i++) {
    const caracter = contenido[i];
    if (entreComillas) {
      if (caracter === '"' && contenido[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (caracter === '"') {
        entreComillas = false;
      } else {
        campo += caracter;
      }
    } else if (caracter === '"') {
      entreComillas = true;
    } else if (caracter === ',') {
      fila.push(campo.trim());
      campo = '';
    } else if (caracter === '\n') {
      fila.push(campo.trim());
      if (fila.some((valor) => valor !== '')) filas.push(fila);
      fila = [];
      campo = '';
    } else {
      campo += caracter;
    }
  }

  if (campo !== '' || fila.length > 0) {
    fila.push(campo.trim());
    if (fila.some((valor) => valor !== '')) filas.push(fila);
  }
  return filas;
}

export function objetosCsv(texto) {
  const filas = leerFilasCsv(texto);
  if (filas.length === 0) return [];
  const headers = filas.shift().map((valor) => valor.trim());
  return filas.map((fila) => Object.fromEntries(headers.map((header, i) => [header, fila[i]?.trim() ?? ''])));
}

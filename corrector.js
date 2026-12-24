// Corrector ortográfico en español (es_AR). Usa window.DICC_ES (diccionario-es_AR.js).
const Corrector = (() => {
  let palabras = null;

  function cargar() {
    if (palabras) return;
    palabras = new Set();
    let prev = '';
    for (const linea of window.DICC_ES.split('\n')) {
      const w = prev.slice(0, parseInt(linea[0], 36)) + linea.slice(1);
      palabras.add(w);
      prev = w;
    }
    window.DICC_ES = null; // libera el texto comprimido
  }

  const minus = w => w.toLocaleLowerCase('es');
  const capital = w => w.charAt(0).toLocaleUpperCase('es') + w.slice(1);

  // aceptadas: Set de palabras aceptadas (en minúscula)
  function correcta(w, aceptadas) {
    if (/\d/.test(w)) return true;
    const m = minus(w);
    if (aceptadas && aceptadas.has(m)) return true;
    if (palabras.has(w) || palabras.has(m)) return true;
    // "Buenos" con mayúscula inicial, "TANGO" o "BUENOS" en mayúsculas
    if (w === w.toLocaleUpperCase('es') && palabras.has(capital(m))) return true;
    return false;
  }

  const LETRAS = 'abcdefghijklmnñopqrstuvwxyzáéíóúü';
  const TILDES = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'úü', n: 'ñ', á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };

  function sugerencias(w) {
    const m = minus(w);
    const vistas = new Set(), primero = [], despues = [];
    const probar = (c, lista) => {
      if (c !== m && !vistas.has(c) && (palabras.has(c) || palabras.has(capital(c)))) {
        vistas.add(c);
        lista.push(palabras.has(c) ? c : capital(c));
      }
    };
    // 1) solo tildes o eñe (el error más común al tipear rápido)
    for (let i = 0; i < m.length; i++)
      for (const t of (TILDES[m[i]] || '')) probar(m.slice(0, i) + t + m.slice(i + 1), primero);
    // 2) una letra de diferencia
    for (let i = 0; i <= m.length; i++) {
      if (i < m.length) probar(m.slice(0, i) + m.slice(i + 1), despues);
      if (i < m.length - 1) probar(m.slice(0, i) + m[i + 1] + m[i] + m.slice(i + 2), despues);
      for (const l of LETRAS) {
        if (i < m.length) probar(m.slice(0, i) + l + m.slice(i + 1), despues);
        probar(m.slice(0, i) + l + m.slice(i), despues);
      }
    }
    // respeta mayúscula inicial o todo en mayúsculas
    const mayus = w === w.toLocaleUpperCase('es') && w.length > 1;
    return [...primero, ...despues].slice(0, 4).map(s =>
      mayus ? s.toLocaleUpperCase('es') : (w[0] !== m[0] ? capital(s) : s));
  }

  // Devuelve las palabras con error de un texto (sin repetir)
  function revisar(texto, aceptadas) {
    cargar();
    const errores = [];
    for (const w of texto.match(/[\p{L}\d]+/gu) || []) {
      if (!correcta(w, aceptadas) && !errores.includes(w)) errores.push(w);
    }
    return errores;
  }

  return { cargar, revisar, sugerencias: w => (cargar(), sugerencias(w)), minus };
})();

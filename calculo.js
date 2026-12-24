// Cuentas, fechas y formatos. Sin pantalla.
export const UNIDADES = { hora: 'horas', programa: 'programas', tema: 'temas', demo: 'demos', 'bloque de 4 h': 'bloques de 4 h',
  episodio: 'episodios', video: 'videos', jornada: 'jornadas', mes: 'meses', servicio: 'servicios', unidad: 'unidades' };
export const plata = n => '$' + Math.round(n).toLocaleString('es-AR');
export const cant = n => n.toLocaleString('es-AR', { maximumFractionDigits: 2 });
export const conUnidad = i => `${cant(i.cantidad)} ${i.cantidad === 1 ? i.unidad : UNIDADES[i.unidad] || i.unidad}`;
export const iso = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
export const sumarDias = (f, n) => { const d = new Date(f + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
export const dias = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
export const fecha = f => f.split('-').reverse().join('/');
export const simple = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export function totales(p) {
  const importes = p.items.map(i => Math.round(i.cantidad * i.precio));
  const subtotal = importes.reduce((a, b) => a + b, 0);
  let descuento = 0;
  if (p.descuento && !p.opciones)
    descuento = p.descuento.tipo === '%' ? Math.round(subtotal * p.descuento.valor / 100) : p.descuento.valor;
  return { importes, subtotal, descuento, total: subtotal - descuento,
    // para comparar clientes: si son opciones, cuenta la más alta
    monto: p.opciones ? Math.max(0, ...importes) : subtotal - descuento };
}

// Devuelve lo que impide generar (errores) y lo que conviene mirar (avisos).
export function controlar(p, hoy = iso(new Date())) {
  const errores = [], avisos = [], t = totales(p);
  if (!p.cliente.trim()) errores.push('Falta el nombre del cliente.');
  if (!p.items.length) errores.push('Agregá al menos un servicio.');
  p.items.forEach((i, n) => {
    const q = i.nombre.trim() || `Servicio ${n + 1}`;
    if (!i.nombre.trim()) errores.push(`El servicio ${n + 1} no tiene nombre.`);
    if (!(i.cantidad > 0)) errores.push(`${q}: falta la cantidad.`);
    if (!(i.precio > 0)) errores.push(`${q}: falta el precio.`);
  });
  if (!p.fecha || !p.validoHasta) errores.push('Falta una fecha.');
  else {
    if (p.validoHasta < p.fecha) errores.push('"Válido hasta" es anterior a la fecha de elaboración.');
    else if (p.validoHasta < hoy) avisos.push('El presupuesto ya está vencido.');
    else if (dias(p.fecha, p.validoHasta) > 60) avisos.push(`Queda válido por ${dias(p.fecha, p.validoHasta)} días.`);
    if (Math.abs(dias(hoy, p.fecha)) > 7) avisos.push(`La fecha de elaboración es ${fecha(p.fecha)}: no es de esta semana.`);
  }
  if (p.opciones && p.items.length === 1) avisos.push('Marcaste opciones alternativas, pero hay una sola.');
  if (p.descuento && !p.opciones) {
    if (!(p.descuento.valor > 0)) errores.push('El descuento está activado, pero no tiene valor.');
    else if (t.total <= 0) errores.push('El descuento es igual o mayor que el total.');
  }
  return { errores, avisos };
}

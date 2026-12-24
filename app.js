import { abrir } from './datos.js';
import { crearPDF } from './pdf.js';
import { UNIDADES, plata, iso, sumarDias, fecha, simple, totales, controlar } from './calculo.js';

const $ = id => document.getElementById(id);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = t => parseFloat(String(t).replace(/\./g, '').replace(',', '.')) || 0;
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ESTADOS = { borrador: 'Borrador', enviado: 'Enviado', aprobado: 'Aprobado', rechazado: 'Rechazado' };
const TIPOS = { estatal: 'Estatal', privada: 'Institución privada', particular: 'Particular' };
const PROPIAS = 'streaming stream videopodcast videopodcasts podcast mastering máster másters médano illia preproducción posproducción khz hz bits full hd reel reels youtube spotify instagram online backline multicámara'.split(' ');

let datos = { presupuestos: {}, cobros: {}, clientes: {}, config: {} }, store, p, aj, vista = 'armar';
const cfg = () => datos.config.main;
const vacio = () => ({ id: nuevoId(), cliente: '', titulo: '', descripcion: '', fecha: iso(new Date()), validoHasta: sumarDias(iso(new Date()), 28),
  items: [], opciones: false, descuento: null, notas: {}, notaExtra: '', estado: 'borrador' });
const copia = o => JSON.parse(JSON.stringify(o));

let reloj;
function aviso(t) { $('msj').textContent = t; $('msj').hidden = false; clearTimeout(reloj); reloj = setTimeout(() => $('msj').hidden = true, 4500); }
const fallo = e => { console.error(e); aviso(e.code === 'permission-denied' ? 'Esta cuenta no tiene permiso para ver los datos.' : 'No se pudo completar. Revisá la conexión y probá de nuevo.'); };

/* ---------- armar ---------- */
const notaActiva = n => p.notas[n.id] ?? (n.siempre || p.items.some(i => (i.notas || []).includes(n.id)));
const textosNotas = () => [...cfg().notas.filter(notaActiva).map(n => n.texto), ...p.notaExtra.split('\n').map(t => t.trim()).filter(Boolean)];

function pintarForm() {
  for (const k of ['cliente', 'titulo', 'descripcion', 'fecha', 'validoHasta', 'notaExtra']) $(k).value = p[k];
  $('opciones').checked = p.opciones;
  $('dtoOn').checked = !!p.descuento;
  $('dtoTipo').value = p.descuento?.tipo || '%'; $('dtoValor').value = p.descuento?.valor ? String(p.descuento.valor).replace('.', ',') : '';
  $('modoTxt').textContent = datos.presupuestos[p.id] ? 'Editar presupuesto' : 'Nuevo presupuesto';
  $('agregar').innerHTML = '<option value="">+ Agregar un servicio</option>' + cfg().servicios.map(s =>
    `<option value="${esc(s.id)}">${esc(s.nombre)} · ${s.precio ? plata(s.precio) + ' por ' + esc(s.unidad) : 'a cotizar'}</option>`).join('') + '<option value="otro">Otro servicio</option>';
  pintarItems(); pintarNotas(); cambio();
}
function pintarItems() {
  $('items').innerHTML = p.items.map((i, n) => `<div class="item" data-n="${n}">
    <label for="nom${n}">Servicio</label><input id="nom${n}" data-k="nombre" value="${esc(i.nombre)}">
    <label for="det${n}">Detalle: qué incluye (opcional)</label><textarea id="det${n}" data-k="detalle">${esc(i.detalle)}</textarea>
    <div class="tres"><div><label for="can${n}">Cantidad</label><input id="can${n}" data-k="cantidad" inputmode="decimal" value="${String(i.cantidad).replace('.', ',')}"></div>
    <div><label for="uni${n}">Unidad</label><select id="uni${n}" data-k="unidad">${[...new Set([...Object.keys(UNIDADES), i.unidad])].map(u => `<option${u === i.unidad ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select></div>
    <div><label for="pre${n}">Precio por unidad</label><input id="pre${n}" data-k="precio" inputmode="numeric" value="${i.precio ? i.precio.toLocaleString('es-AR') : ''}" placeholder="$"></div></div>
    <footer><button class="txt" data-quitar>Quitar</button><b></b></footer></div>`).join('');
}
function pintarNotas() {
  $('notas').innerHTML = cfg().notas.map(n => `<label class="ch"><input type="checkbox" id="nota-${esc(n.id)}" data-nota="${esc(n.id)}"${notaActiva(n) ? ' checked' : ''}><span>${esc(n.texto)}</span></label>`).join('');
}
let espera;
function cambio() {
  const t = totales(p);
  document.querySelectorAll('#items .item b').forEach((b, n) => b.textContent = plata(t.importes[n]));
  $('dtoLab').hidden = p.opciones; $('dto').hidden = p.opciones || !p.descuento;
  $('total').innerHTML = p.opciones ? '<p>Cada opción muestra su importe, sin total.</p>' :
    (t.descuento ? `<p>Subtotal ${plata(t.subtotal)} · Descuento -${plata(t.descuento)}</p>` : '') + `<div class="total"><span>Total</span><span>${plata(t.total)}</span></div>`;
  try { localStorage.setItem('em:borrador', JSON.stringify(p)); } catch {}
  clearTimeout(espera); espera = setTimeout(revisar, 350);
}
const campos = () => [[p, 'titulo'], [p, 'descripcion'], [p, 'notaExtra'], ...p.items.flatMap(i => [[i, 'nombre'], [i, 'detalle']])];
function revisar() {
  const { errores, avisos } = controlar(p);
  const parecido = Object.values(datos.clientes).find(c => simple(c.nombre) === simple(p.cliente) && c.nombre !== p.cliente.trim());
  if (parecido) avisos.push(`El cliente se va a guardar como "${parecido.nombre}", que ya existe.`);
  let mal = [];
  if (window.DICC_ES !== undefined) {
    const ok = new Set([...PROPIAS, ...(cfg().palabras || []), ...(p.cliente.toLocaleLowerCase('es').match(/[\p{L}\d]+/gu) || [])]);
    mal = Corrector.revisar(campos().map(([o, k]) => o[k]).join(' \n '), ok);
  }
  $('revision').innerHTML =
    (errores.length ? `<div class="av e"><b>Para generar el PDF:</b>${errores.map(e => `<p>${esc(e)}</p>`).join('')}</div>` : '') +
    (avisos.length ? `<div class="av">${avisos.map(e => `<p>${esc(e)}</p>`).join('')}</div>` : '') +
    (mal.length ? `<div class="av"><b>Revisá la ortografía</b>${mal.slice(0, 8).map(w => `<div class="pal" data-w="${esc(w)}"><span>${esc(w)}:</span>${Corrector.sugerencias(w).map(s => `<button data-s="${esc(s)}">${esc(s)}</button>`).join('')}<button data-ok>Está bien</button></div>`).join('')}</div>` : '') ;
  for (const b of ['compartir', 'bajar']) $(b).disabled = errores.length > 0;
}
$('revision').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const w = b.closest('.pal').dataset.w;
  if ('ok' in b.dataset) return store.guardar('config', 'main', { ...cfg(), palabras: [...(cfg().palabras || []), w.toLocaleLowerCase('es')] }).then(revisar, fallo);
  const re = new RegExp(`(?<![\\p{L}\\d])${w}(?![\\p{L}\\d])`, 'gu');
  campos().forEach(([o, k]) => o[k] = o[k].replace(re, b.dataset.s));
  pintarForm(); revisar();
};
for (const k of ['cliente', 'titulo', 'descripcion', 'fecha', 'validoHasta', 'notaExtra']) $(k).oninput = e => { p[k] = e.target.value; cambio(); };
$('fecha').onchange = () => { if (p.fecha) { p.validoHasta = $('validoHasta').value = sumarDias(p.fecha, 28); cambio(); } };
$('items').oninput = e => {
  const i = p.items[e.target.closest('.item').dataset.n], k = e.target.dataset.k;
  i[k] = k === 'cantidad' ? num(e.target.value.replace('.', ',')) : k === 'precio' ? num(e.target.value.replace(/\D/g, '')) : e.target.value;
  if (k === 'precio') e.target.value = i.precio ? i.precio.toLocaleString('es-AR') : '';
  cambio();
};
$('items').onclick = e => { if ('quitar' in e.target.dataset) { p.items.splice(e.target.closest('.item').dataset.n, 1); pintarItems(); pintarNotas(); cambio(); } };
$('agregar').onchange = e => {
  const s = cfg().servicios.find(x => x.id === e.target.value);
  p.items.push(s ? { nombre: s.nombre, detalle: s.detalle || '', cantidad: 1, unidad: s.unidad, precio: s.precio, notas: s.notas } : { nombre: '', detalle: '', cantidad: 1, unidad: 'servicio', precio: 0, notas: [] });
  e.target.value = ''; pintarItems(); pintarNotas(); cambio();
};
$('opciones').onchange = e => { p.opciones = e.target.checked; cambio(); };
const leerDto = () => { p.descuento = $('dtoOn').checked ? { tipo: $('dtoTipo').value, valor: $('dtoTipo').value === '%' ? num($('dtoValor').value.replace('.', ',')) : num($('dtoValor').value.replace(/\D/g, '')) } : null; cambio(); };
$('dtoOn').onchange = $('dtoTipo').onchange = $('dtoValor').oninput = leerDto;
$('notas').onchange = e => { p.notas[e.target.dataset.nota] = e.target.checked; cambio(); };

/* ---------- guardar y PDF ---------- */
// Devuelve el nombre como está en la lista y, si es nuevo, lo agrega.
function clienteGuardado(nombre) {
  const c = Object.values(datos.clientes).find(c => simple(c.nombre) === simple(nombre));
  if (!c) store.guardar('clientes', nuevoId(), { nombre }).catch(fallo);
  return c ? c.nombre : nombre;
}
async function guardar(estado) {
  p.cliente = p.cliente.trim();
  if (p.cliente) p.cliente = $('cliente').value = clienteGuardado(p.cliente);
  if (estado && p.estado === 'borrador') p.estado = estado;
  p.creado ??= Date.now();
  const q = { ...copia(p), notasTexto: textosNotas(), estudio: copia(cfg().estudio) };
  cambio();
  store.guardar('presupuestos', p.id, q).catch(fallo);
  $('modoTxt').textContent = 'Editar presupuesto';
  return q;
}
const archivo = q => new File([crearPDF(q, q.estudio, q.notasTexto).output('blob')],
  `Presupuesto El Médano - ${q.cliente.replace(/[\\/:*?"<>|]/g, '-')} - ${q.fecha}.pdf`, { type: 'application/pdf' });
function descargar(f) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const compartir = f => navigator.share({ files: [f] }).catch(e => { if (e.name !== 'AbortError') descargar(f); });
const puedeCompartir = () => { try { return matchMedia('(pointer:coarse)').matches && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] }); } catch { return false; } };
const generar = accion => async () => {
  if (controlar(p).errores.length) return revisar();
  try { accion(archivo(await guardar('enviado'))); } catch (e) { fallo(e); }
};
$('compartir').onclick = generar(compartir); $('bajar').onclick = generar(descargar);
$('guardar').onclick = async () => { if (!p.cliente.trim()) return aviso('Poné el nombre del cliente para guardarlo.'); await guardar(); aviso('Guardado en el historial.'); };
$('nuevo').onclick = () => { p = vacio(); pintarForm(); scrollTo(0, 0); };

/* ---------- historial ---------- */
const todosP = () => Object.entries(datos.presupuestos).map(([id, q]) => ({ ...q, id })).sort((a, b) => (b.creado || 0) - (a.creado || 0));
function pintarHistorial() {
  const b = simple($('buscar').value), l = todosP().filter(q => simple(q.cliente + ' ' + q.titulo + ' ' + q.items.map(i => i.nombre)).includes(b));
  $('lista').innerHTML = l.map(q => `<div class="fila" data-id="${esc(q.id)}"><div><b>${esc(q.cliente)}</b><b>${q.opciones ? 'Hasta ' : ''}${plata(totales(q).monto)}</b></div>
    <small>${esc(q.titulo || q.items[0]?.nombre || 'Sin servicios')} · ${fecha(q.fecha)}${textoCobrado(q)}</small>
    <div class="ac"><select aria-label="Estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}"${k === q.estado ? ' selected' : ''}>${v}</option>`).join('')}</select>
    <button class="txt" data-a="pdf">PDF</button><button class="txt" data-a="cobrar">Cobrar</button><button class="txt" data-a="editar">Editar</button><button class="txt" data-a="duplicar">Duplicar</button><button class="txt" data-a="borrar">Borrar</button></div></div>`).join('') || '<p>No hay presupuestos para mostrar.</p>';
}
$('buscar').oninput = pintarHistorial;
$('lista').onchange = e => { const { id } = e.target.closest('.fila').dataset; store.guardar('presupuestos', id, { ...datos.presupuestos[id], estado: e.target.value }).catch(fallo); if (p.id === id) p.estado = e.target.value; };
$('lista').onclick = e => {
  const a = e.target.dataset.a; if (!a) return;
  const { id } = e.target.closest('.fila').dataset, q = copia(datos.presupuestos[id]);
  if (a === 'pdf') { if (controlar(q).errores.length) return aviso('Está incompleto: abrilo con Editar.'); return (puedeCompartir() ? compartir : descargar)(archivo(q)); }
  if (a === 'borrar') {
    if (e.target.textContent === 'Borrar') { e.target.textContent = '¿Seguro? Tocá otra vez'; return; }
    return store.borrar('presupuestos', id).catch(fallo);
  }
  if (a === 'cobrar') return cobrar({ ...q, id });
  delete q.notasTexto; delete q.estudio;
  p = a === 'editar' ? { ...vacio(), ...q, id } : { ...vacio(), ...q, id: nuevoId(), estado: 'borrador', fecha: vacio().fecha, validoHasta: vacio().validoHasta };
  if (a === 'duplicar') delete p.creado;
  pintarForm(); ver('armar');
};

/* ---------- cobros ---------- */
const todosC = () => Object.entries(datos.cobros).map(([id, c]) => ({ ...c, id })).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creado || 0) - (a.creado || 0));
const cobrado = id => todosC().filter(c => c.presupuesto === id).reduce((a, c) => a + c.monto, 0);
function textoCobrado(q) {
  const c = cobrado(q.id), falta = totales(q).monto - c;
  return !c ? '' : ` · cobrado, ${plata(c)}` + (q.opciones ? '' : falta > 0 ? ` · falta, ${plata(falta)}` : ' · pagado');
}
let vinculo = null; // presupuesto al que corresponde el cobro que se está cargando
let cobroEditado = null; // el cobro que se está corrigiendo
function modoCobro(c) {
  cobroEditado = c; $('coCancelar').hidden = !c;
  $('coTitulo').textContent = c ? 'Editar cobro' : 'Registrar un cobro'; $('coGuardar').textContent = c ? 'Guardar cambios' : 'Registrar cobro';
}
function limpiarCobro() {
  modoCobro(null); vinculo = null; $('coVinculo').textContent = '';
  for (const k of ['coCliente', 'coMonto', 'coConcepto']) $(k).value = '';
  $('coFecha').value = iso(new Date());
}
function cobrar(q) {
  ver('cobros'); vinculo = q;
  const falta = Math.max(0, totales(q).monto - cobrado(q.id));
  $('coCliente').value = q.cliente; $('coConcepto').value = q.titulo || q.items[0]?.nombre || '';
  $('coMonto').value = q.opciones || !falta ? '' : falta.toLocaleString('es-AR');
  $('coVinculo').textContent = `Del presupuesto del ${fecha(q.fecha)}.` + (q.opciones ? '' : ` Falta cobrar ${plata(falta)}: si es una seña, cambiá el monto.`);
}
$('coMonto').oninput = e => { const n = num(e.target.value.replace(/\D/g, '')); e.target.value = n ? n.toLocaleString('es-AR') : ''; };
$('coCliente').oninput = e => { if (vinculo && simple(e.target.value) !== simple(vinculo.cliente)) { vinculo = null; $('coVinculo').textContent = ''; } };
$('coGuardar').onclick = () => {
  const nombre = $('coCliente').value.trim(), monto = num($('coMonto').value.replace(/\D/g, '')), f = $('coFecha').value;
  if (!nombre) return aviso('Falta el cliente.');
  if (!monto) return aviso('Falta el monto.');
  if (!f) return aviso('Falta la fecha.');
  if (f > iso(new Date())) return aviso('La fecha todavía no llegó: revisala.');
  const q = vinculo && datos.presupuestos[vinculo.id];
  const antes = cobroEditado, sigue = antes && simple(antes.cliente) === simple(nombre) ? antes.presupuesto : null;
  store.guardar('cobros', antes?.id || nuevoId(), { cliente: clienteGuardado(nombre), monto, fecha: f, concepto: $('coConcepto').value.trim(), presupuesto: q ? vinculo.id : sigue, creado: antes?.creado || Date.now() }).catch(fallo);
  // si pagó, el presupuesto está aprobado
  if (q && q.estado !== 'aprobado') { store.guardar('presupuestos', vinculo.id, { ...q, estado: 'aprobado' }).catch(fallo); if (p.id === vinculo.id) p.estado = 'aprobado'; }
  limpiarCobro(); aviso(antes ? 'Cobro corregido.' : 'Cobro registrado.');
};
function pintarCobros() {
  $('coLista').innerHTML = todosC().slice(0, 50).map(c => `<div class="fila" data-id="${esc(c.id)}"><div><b>${esc(c.cliente)}</b><b>${plata(c.monto)}</b></div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><small>${fecha(c.fecha)}${c.concepto ? ' · ' + esc(c.concepto) : ''}</small><span style="flex:none"><button class="txt" data-editar>Editar</button><button class="txt" data-b>Quitar</button></span></div></div>`).join('') || '<p>Todavía no hay cobros.</p>';
}
$('coCancelar').onclick = limpiarCobro;
$('coLista').onclick = e => {
  const { id } = e.target.closest('.fila')?.dataset || {};
  if ('editar' in e.target.dataset) {
    const c = datos.cobros[id]; limpiarCobro(); modoCobro({ ...c, id });
    $('coCliente').value = c.cliente; $('coMonto').value = c.monto.toLocaleString('es-AR'); $('coFecha').value = c.fecha; $('coConcepto').value = c.concepto || '';
    return scrollTo(0, 0);
  }
  if ('b' in e.target.dataset) {
    if (e.target.textContent === 'Quitar') return e.target.textContent = '¿Seguro?';
    if (cobroEditado?.id === id) limpiarCobro();
    store.borrar('cobros', id).catch(fallo);
  }
};

/* ---------- clientes ---------- */
function pintarAnalisis(lista) {
  const anio = x => x.fecha.slice(0, 4), hoy = iso(new Date()).slice(0, 4), elegido = $('anio').value;
  const anios = [...new Set([hoy, ...todosP().map(anio), ...todosC().map(anio)])].filter(Boolean).sort().reverse();
  $('anio').innerHTML = anios.map(a => `<option>${esc(a)}</option>`).join('') + '<option value="todos">Todos los años</option>';
  $('anio').value = elegido === 'todos' || anios.includes(elegido) ? elegido : hoy;
  const entra = x => $('anio').value === 'todos' || anio(x) === $('anio').value;
  const tipoDe = Object.fromEntries(lista.map(c => [simple(c.nombre), c.tipo])), r = {}, g = {};
  const de = n => r[simple(n)] ??= { nombre: n, n: 0, max: 0, apr: 0, pago: 0, trabajos: new Set() };
  const grupo = n => { const t = tipoDe[simple(n)]; return g[TIPOS[t] ? t : ''] ??= { n: 0, total: 0, apr: 0, pago: 0 }; };
  for (const q of todosP()) if (q.estado !== 'borrador' && entra(q)) {
    const m = totales(q).monto, x = de(q.cliente), y = grupo(q.cliente);
    x.n++; x.max = Math.max(x.max, m); y.n++; y.total += m;
    if (q.estado === 'aprobado') { x.apr += m; y.apr += m; }
  }
  // la seña y el saldo de un presupuesto son un solo trabajo; sin presupuesto, cuenta uno por día
  for (const c of todosC()) if (entra(c)) { const x = de(c.cliente); x.pago += c.monto; x.trabajos.add(c.presupuesto || c.fecha); grupo(c.cliente).pago += c.monto; }
  $('porTipo').innerHTML = Object.entries({ ...TIPOS, '': 'Sin definir' }).filter(([k]) => k || g[k]).map(([k, v]) => { const x = g[k] || { n: 0, total: 0, apr: 0, pago: 0 };
    return `<div class="fila"><div><b>${v}</b><b>${x.n}</b></div><small>presupuestado, ${plata(x.total)} · aprobado, ${plata(x.apr)} · cobrado, ${plata(x.pago)}</small></div>`; }).join('');
  for (const x of Object.values(r)) x.veces = x.trabajos.size;
  const k = $('orden').value, cuenta = k === 'n' || k === 'veces', o = Object.values(r).filter(x => x[k]).sort((a, b) => b[k] - a[k]).slice(0, 15);
  $('ranking').innerHTML = o.map((x, i) => `<div class="fila"><div><b>${i + 1}. ${esc(x.nombre)}</b><b>${cuenta ? x[k] : plata(x[k])}</b></div>
    <small>pagó ${plata(x.pago)} · vino ${x.veces} ${x.veces === 1 ? 'vez' : 'veces'} · pidió ${x.n} ${x.n === 1 ? 'presupuesto' : 'presupuestos'}</small><div class="barra" style="width:${x[k] / o[0][k] * 100}%"></div></div>`).join('')
    || `<p>${k === 'pago' || k === 'veces' ? 'Se completa a medida que registren cobros.' : 'Se completa a medida que envían presupuestos.'}</p>`;
}
function pintarClientes() {
  const lista = Object.entries(datos.clientes).map(([id, c]) => ({ id, nombre: c.nombre, tipo: c.tipo })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  $('listaClientes').innerHTML = lista.map(c => `<option value="${esc(c.nombre)}">`).join('');
  pintarAnalisis(lista);
  const f = simple($('filtro').value);
  $('todos').innerHTML = lista.filter(c => simple(c.nombre).includes(f) || editando?.id === c.id).map(c => `<div class="fila" data-id="${esc(c.id)}">${editando?.id === c.id ? `<label for="cliEditar">Nombre</label>
    <input id="cliEditar" list="listaClientes" autocomplete="off" autocapitalize="words" value="${esc(editando.nombre)}">
    <label for="cliTipo">Tipo de cliente</label><select id="cliTipo">${Object.entries({ '': 'Sin definir', ...TIPOS }).map(([k, v]) => `<option value="${k}"${k === editando.tipo ? ' selected' : ''}>${v}</option>`).join('')}</select><p id="cliAyuda"></p>
    <div class="ac"><button class="b" data-guardar>Guardar</button><button class="txt" data-cancelar>Cancelar</button></div>`
    : `<div><span>${esc(c.nombre)}${TIPOS[c.tipo] ? `<br><small>${TIPOS[c.tipo]}</small>` : ''}</span><span style="flex:none"><button class="txt" data-editar>Editar</button><button class="txt" data-b>Quitar</button></span></div>`}</div>`).join('') || '<p>No hay clientes con ese nombre.</p>';
  if (editando) ayudaCliente();
}
let editando = null; // { id, nombre, tipo }: el cliente que se está corrigiendo
const suyosEn = (col, nombre) => Object.entries(datos[col]).filter(([, q]) => simple(q.cliente) === simple(nombre));
const otroIgual = () => Object.entries(datos.clientes).find(([id, c]) => id !== editando.id && simple(c.nombre) === simple(editando.nombre));
function ayudaCliente() {
  const boton = document.querySelector('[data-guardar]'); if (!boton) return;
  const otro = otroIgual(), viejo = datos.clientes[editando.id].nombre, n = suyosEn('presupuestos', viejo).length, m = suyosEn('cobros', viejo).length;
  boton.textContent = otro ? 'Unir los dos' : 'Guardar'; boton.disabled = !editando.nombre.trim();
  $('cliAyuda').textContent = otro
    ? `"${otro[1].nombre}" ya existe. Al unirlos, "${viejo}" sale de la lista${n + m ? ` y pasa todo lo suyo (presupuestos: ${n}, cobros: ${m}) a "${otro[1].nombre}"` : ''}. No se puede deshacer.`
    : 'Para unirlo con otro cliente, escribí o elegí el nombre del otro.';
}
function guardarCliente() {
  const { id, tipo } = editando, viejo = datos.clientes[id].nombre, otro = otroIgual();
  const nombre = otro ? otro[1].nombre : editando.nombre.trim();
  editando = null;
  if (p && simple(p.cliente) === simple(viejo)) { p.cliente = $('cliente').value = nombre; cambio(); }
  Promise.all([...['presupuestos', 'cobros'].flatMap(col => suyosEn(col, viejo).map(([k, q]) => store.guardar(col, k, { ...q, cliente: nombre }))),
    ...(otro ? [store.borrar('clientes', id), ...(tipo && !otro[1].tipo ? [store.guardar('clientes', otro[0], { ...otro[1], tipo })] : [])] : [store.guardar('clientes', id, { nombre, tipo })])]).catch(fallo);
  aviso(otro ? `Listo: quedó todo en "${nombre}".` : 'Cambios guardados en el cliente.');
}
$('orden').onchange = $('anio').onchange = $('filtro').oninput = pintarClientes;
$('cliSub').onclick = e => {
  const s = e.target.dataset.s; if (!s) return;
  document.querySelectorAll('#cliSub button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.s === s); $(b.dataset.s).hidden = b.dataset.s !== s; });
};
$('cliAgregar').onclick = () => {
  const n = $('cliNuevo').value.trim(); if (!n) return;
  if (Object.values(datos.clientes).some(c => simple(c.nombre) === simple(n))) return aviso('Ese cliente ya está en la lista.');
  store.guardar('clientes', nuevoId(), { nombre: n }).catch(fallo); $('cliNuevo').value = '';
};
$('todos').oninput = e => { editando[e.target.id === 'cliTipo' ? 'tipo' : 'nombre'] = e.target.value; ayudaCliente(); };
$('todos').onclick = e => {
  const d = e.target.dataset;
  if ('editar' in d) { const { id } = e.target.closest('.fila').dataset; const c = datos.clientes[id]; editando = { id, nombre: c.nombre, tipo: c.tipo || '' }; pintarClientes(); return $('cliEditar').focus(); }
  if ('cancelar' in d) { editando = null; return pintarClientes(); }
  if ('guardar' in d) return guardarCliente();
  if ('b' in e.target.dataset) { if (e.target.textContent === 'Quitar') e.target.textContent = '¿Seguro?'; else store.borrar('clientes', e.target.closest('.fila').dataset.id).catch(fallo); }
};

/* ---------- ajustes ---------- */
function pintarAjustes() {
  $('ajServ').innerHTML = aj.servicios.map((s, n) => `<div class="item" data-l="servicios" data-n="${n}">
    <label for="sn${n}">Servicio</label><input id="sn${n}" data-k="nombre" value="${esc(s.nombre)}">
    <div class="dos"><div><label for="su${n}">Unidad</label><select id="su${n}" data-k="unidad">${[...new Set([...Object.keys(UNIDADES), s.unidad])].map(u => `<option${u === s.unidad ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select></div>
    <div><label for="sp${n}">Precio (vacío: a cotizar)</label><input id="sp${n}" data-k="precio" inputmode="numeric" value="${s.precio ? s.precio.toLocaleString('es-AR') : ''}"></div></div>
    <label for="sd${n}">Detalle que se agrega solo</label><textarea id="sd${n}" data-k="detalle">${esc(s.detalle)}</textarea>
    <p class="et">Notas que se marcan solas</p>${aj.notas.filter(x => !x.siempre).map(x => `<label class="ch"><input type="checkbox" data-nota="${esc(x.id)}"${s.notas.includes(x.id) ? ' checked' : ''}><span>${esc(x.texto)}</span></label>`).join('')}
    <footer><button class="txt" data-quitar>Quitar servicio</button></footer></div>`).join('');
  $('ajNotas').innerHTML = aj.notas.map((x, n) => `<div class="item" data-l="notas" data-n="${n}"><label for="nt${n}">Texto</label><textarea id="nt${n}" data-k="texto" spellcheck="true">${esc(x.texto)}</textarea>
    <label class="ch"><input type="checkbox" data-k="siempre"${x.siempre ? ' checked' : ''}><span>En todos los presupuestos</span></label><footer><button class="txt" data-quitar>Quitar nota</button></footer></div>`).join('');
}
$('ajustes').addEventListener('input', e => {
  const f = e.target.closest('.item'); if (!f) return;
  const o = aj[f.dataset.l][f.dataset.n], { k, nota } = e.target.dataset;
  if (nota) o.notas = e.target.checked ? [...o.notas, nota] : o.notas.filter(x => x !== nota);
  else if (k === 'siempre') o.siempre = e.target.checked;
  else if (k === 'precio') { o.precio = num(e.target.value.replace(/\D/g, '')); e.target.value = o.precio ? o.precio.toLocaleString('es-AR') : ''; }
  else o[k] = e.target.value;
});
$('ajustes').addEventListener('click', e => { if ('quitar' in e.target.dataset) { const f = e.target.closest('.item'); aj[f.dataset.l].splice(f.dataset.n, 1); pintarAjustes(); } });
$('servNuevo').onclick = () => { aj.servicios.push({ id: nuevoId(), nombre: '', unidad: 'hora', precio: 0, detalle: '', notas: [] }); pintarAjustes(); $('sn' + (aj.servicios.length - 1)).focus(); };
$('notaNueva').onclick = () => { aj.notas.push({ id: nuevoId(), texto: '', siempre: false }); pintarAjustes(); $('nt' + (aj.notas.length - 1)).focus(); };
$('ajGuardar').onclick = () => {
  aj.servicios = aj.servicios.filter(s => s.nombre.trim()); aj.notas = aj.notas.filter(n => n.texto.trim());
  store.guardar('config', 'main', { ...cfg(), servicios: copia(aj.servicios), notas: copia(aj.notas) }).then(() => { pintarForm(); aviso('Cambios guardados.'); }, fallo);
};
$('importar').onchange = async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text());
    if (!d.config?.servicios) throw new Error('archivo inválido');
    const hay = new Set(Object.values(datos.clientes).map(c => simple(c.nombre)));
    await store.guardar('config', 'main', d.config);
    for (const x of d.clientes || []) { const c = typeof x === 'string' ? { nombre: x } : x; if (!hay.has(simple(c.nombre))) await store.guardar('clientes', nuevoId(), c); }
    for (const [id, q] of Object.entries(d.presupuestos || {})) await store.guardar('presupuestos', id, q);
    for (const [id, c] of Object.entries(d.cobros || {})) await store.guardar('cobros', id, c);
    aviso('Datos cargados.'); ver('armar');
  } catch (err) { console.error(err); aviso('No se pudo cargar ese archivo.'); }
  e.target.value = '';
};
$('exportar').onclick = () => descargar(new File([JSON.stringify({ config: cfg(), clientes: Object.values(datos.clientes), presupuestos: datos.presupuestos, cobros: datos.cobros }, null, 1)], `Presupuestos - copia ${iso(new Date())}.json`, { type: 'application/json' }));

/* ---------- navegación y arranque ---------- */
const VERSION = document.querySelector('meta[name=version]').content;
let ultima = VERSION;
async function buscarVersion() {
  try {
    ultima = (await (await fetch('version.json?' + Date.now(), { cache: 'no-store' })).json()).v;
    if (ultima === VERSION) return;
    // solo frena si la página nueva ya se puede bajar y no es la que se acaba de probar
    const pagina = await (await fetch('./?v=' + ultima, { cache: 'no-store' })).text();
    if (!pagina.includes(`name="version" content="${ultima}"`) || new URLSearchParams(location.search).get('v') === ultima) return;
  } catch { return; } // sin conexión: se busca la próxima vez
  $('nueva').hidden = false;
  document.querySelector('header').inert = document.querySelector('main').inert = true;
  $('actualizar').focus();
}
$('actualizar').onclick = () => {
  const cobro = Object.fromEntries(['coCliente', 'coMonto', 'coFecha', 'coConcepto', 'coVinculo'].map(k => [k, k === 'coVinculo' ? $(k).textContent : $(k).value]));
  try { sessionStorage.setItem('em:seguir', JSON.stringify({ vista, cobro, vinculo, cobroEditado, editando, aj })); } catch {}
  location.replace('./?v=' + ultima);
};
// Después de actualizar, vuelve a donde estaba con lo que se estaba cargando.
function seguir() {
  let s; try { s = JSON.parse(sessionStorage.getItem('em:seguir')); sessionStorage.removeItem('em:seguir'); } catch {}
  if (!s || !cfg()) return;
  ver(s.vista);
  if (s.vista === 'cobros') {
    modoCobro(s.cobroEditado); vinculo = s.vinculo;
    for (const [k, v] of Object.entries(s.cobro)) $(k)[k === 'coVinculo' ? 'textContent' : 'value'] = v;
  }
  if (s.vista === 'ajustes' && s.aj) { aj = s.aj; pintarAjustes(); }
  if (s.vista === 'clientes') { editando = s.editando; pintarClientes(); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) buscarVersion(); });
setInterval(buscarVersion, 10 * 60 * 1000);
buscarVersion();
function ver(v) {
  vista = cfg() ? v : 'ajustes';
  $('puerta').hidden = true; $('nav').hidden = false;
  document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-current', b.dataset.v === vista));
  for (const s of ['armar', 'historial', 'cobros', 'clientes', 'ajustes']) $(s).hidden = s !== vista;
  if (!cfg()) return aviso('Primero cargá el archivo de datos iniciales, abajo de todo.');
  if (vista === 'cobros') limpiarCobro();
  if (vista === 'ajustes') { aj = copia(cfg()); pintarAjustes(); }
  scrollTo(0, 0);
}
$('nav').onclick = e => e.target.dataset.v && ver(e.target.dataset.v);
let listo = false;
function alCambiar(c, d) {
  datos[c] = d;
  if (c === 'config' && !listo) {
    listo = true;
    try { p = { ...vacio(), ...JSON.parse(localStorage.getItem('em:borrador')) }; } catch { p = vacio(); }
    if (cfg()) pintarForm();
    ver('armar'); seguir();
  } else if (c === 'config' && cfg()) pintarForm();
  if (c !== 'config') { pintarHistorial(); pintarCobros(); pintarClientes(); }
}
$('compartir').hidden = !puedeCompartir(); if (puedeCompartir()) $('bajar').classList.remove('p');
document.querySelector('script[src^=diccionario]').addEventListener('load', () => cfg() && p && revisar());
abrir({ alCambiar, alError: e => { fallo(e); if (e.code === 'permission-denied') $('puertaTxt').textContent = 'Esta cuenta no tiene permiso. Tocá Salir y entrá con otra.'; }, alUsuario: u => {
  listo = false; $('salir').hidden = !u; $('entrar').hidden = !!u;
  if (!u) { $('nav').hidden = true; for (const s of ['armar', 'historial', 'cobros', 'clientes', 'ajustes']) $(s).hidden = true; $('puerta').hidden = false; }
  $('puertaTxt').textContent = u ? 'Cargando…' : 'Entrá con tu cuenta para ver y armar presupuestos.';
} }).then(s => { store = s; }, e => { fallo(e); $('puertaTxt').textContent = 'No se pudo cargar. Revisá la conexión y abrí la página de nuevo.'; });
$('entrar').onclick = () => store.entrar().catch(fallo);
$('salir').onclick = () => store.salir();

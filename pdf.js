// Dibuja el presupuesto en A4. Estilo: última hoja del plan de trabajo (Bebas Neue, naranja #E94E12).
import { totales, plata, conUnidad, fecha } from './calculo.js';
const NEGRO = '#1D1D1D', GRIS = '#5C5652', NARANJA = '#E94E12', OXIDO = '#8B250D', LINEA = '#DDDAD8';
const M = 16, D = 194, ALTO = 297, FONDO = 281, PT = .3528;

export function crearPDF(p, estudio, notas) {
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.addFileToVFS('b.ttf', window.BEBAS_TTF); doc.addFont('b.ttf', 'Bebas', 'normal');
  doc.addFileToVFS('r.ttf', window.ARIMO_TTF); doc.addFont('r.ttf', 'Arimo', 'normal');
  doc.addFileToVFS('n.ttf', window.ARIMO_N_TTF); doc.addFont('n.ttf', 'Arimo', 'bold');
  doc.setProperties({ title: 'Presupuesto - ' + p.cliente, author: estudio.nombre });
  const t = totales(p);
  let y = M;

  const fuente = (f, pt, color, est = 'normal') => { doc.setFont(f, est); doc.setFontSize(pt); doc.setTextColor(color); };
  const cuerpo = (pt, color = NEGRO, est) => fuente('Arimo', pt, color, est);
  const titulo = (pt, color = NEGRO) => fuente('Bebas', pt, color);
  const linea = (yy, color = LINEA, ancho = .2) => { doc.setDrawColor(color); doc.setLineWidth(ancho); doc.line(M, yy, D, yy); };
  const lugar = alto => { if (y + alto > FONDO) { doc.addPage(); y = M + 4; return true; } };
  // párrafo que puede seguir en otra hoja; y queda en la base del renglón siguiente
  const parrafo = (texto, x, ancho, pt) => {
    const alto = pt * PT * 1.42;
    for (const r of doc.splitTextToSize(texto, ancho)) { lugar(1); doc.text(r, x, y); y += alto; }
  };

  // Encabezado
  doc.addImage(window.LOGO_PNG, 'PNG', M, y - 3, 25, 25 * 712 / 684, 'logo', 'MEDIUM');
  cuerpo(8.8, GRIS);
  const cab = [['CUIT: ', estudio.cuit], ['Fecha de elaboración: ', fecha(p.fecha)], ['Válido hasta: ', fecha(p.validoHasta)]];
  titulo(24);
  const tit = doc.splitTextToSize((p.titulo.trim() || p.items[0].nombre).toUpperCase(), 92);
  let yt = y + 20 - (tit.length - 1) * 9;
  cuerpo(7.6, NARANJA, 'bold'); doc.text('PRESUPUESTO', 47, yt - 9, { charSpace: .4 });
  titulo(24); tit.forEach((r, n) => doc.text(r, 47, yt + n * 9));
  cab.forEach(([a, b], n) => {
    const yy = y + 10 + n * 5;
    cuerpo(8.8, NEGRO, 'bold'); doc.text(b, D, yy, { align: 'right' });
    const w = doc.getTextWidth(b); cuerpo(8.8, GRIS); doc.text(a, D - w - .6, yy, { align: 'right' });
  });
  y += 26; linea(y, NARANJA, .5); y += 7;

  // Cliente y descripción
  cuerpo(7.8, GRIS, 'bold'); doc.text('CLIENTE', M, y, { charSpace: .3 });
  cuerpo(10.5, NEGRO, 'bold');
  const cl = doc.splitTextToSize(p.cliente, 145); cl.forEach(r => { doc.text(r, 38, y); y += 5; });
  if (p.descripcion.trim()) { y += 2; cuerpo(9.7); parrafo(p.descripcion.trim(), M, D - M, 9.7); }
  y += 5;

  // Tabla
  const cabTabla = () => {
    titulo(11, OXIDO);
    doc.text('SERVICIO', M, y); doc.text('CANT.', 127, y, { align: 'center' });
    doc.text('PRECIO UNITARIO', 166, y, { align: 'right' }); doc.text('IMPORTE', D, y, { align: 'right' });
    y += 2.2; linea(y, NEGRO, .4); y += 5.6;
  };
  lugar(25); cabTabla();
  p.items.forEach((i, n) => {
    cuerpo(9.6, NEGRO, p.opciones ? 'bold' : 'normal');
    const nom = doc.splitTextToSize((p.opciones ? `Opción ${n + 1}: ` : '') + i.nombre, 92);
    cuerpo(8.6);
    const det = i.detalle.trim() ? doc.splitTextToSize(i.detalle.trim(), 92) : [];
    if (lugar(Math.min(nom.length * 4.8 + det.length * 4.2 + 3, 240))) cabTabla();
    const y0 = y;
    cuerpo(9.6); doc.text(conUnidad(i), 127, y0, { align: 'center' }); doc.text(plata(i.precio), 166, y0, { align: 'right' });
    cuerpo(7.8, GRIS); doc.text('por ' + i.unidad, 166, y0 + 3.8, { align: 'right' });
    cuerpo(9.6, NEGRO, 'bold'); doc.text(plata(t.importes[n]), D, y0, { align: 'right' });
    cuerpo(9.6, NEGRO, p.opciones ? 'bold' : 'normal'); nom.forEach(r => { doc.text(r, M, y); y += 4.8; });
    cuerpo(8.6, GRIS); det.forEach(r => { if (lugar(1)) cuerpo(8.6, GRIS); doc.text(r, M, y); y += 4.2; });
    y = Math.max(y, y0 + 7) - 1.2; linea(y); y += 5.8;
  });

  // Totales
  lugar(26);
  if (p.opciones) {
    cuerpo(9, GRIS); doc.text('Las opciones son alternativas: no se suman.', M, y); y += 6;
  } else {
    if (t.descuento) {
      const fila = (a, b, c) => { cuerpo(9.6, c); doc.text(a, M, y); doc.text(b, D, y, { align: 'right' }); y += 5.4; };
      fila('Subtotal', plata(t.subtotal), NEGRO);
      fila('Descuento' + (p.descuento.tipo === '%' ? ` (${String(p.descuento.valor).replace('.', ',')} %)` : ''), '-' + plata(t.descuento), OXIDO);
      y -= 1.5;
    } else y -= 5.8;
    linea(y, NEGRO, .4); y += 8.5;
    titulo(15); doc.text('TOTAL', M, y); titulo(22, NARANJA); doc.text(plata(t.total), D, y, { align: 'right' }); y += 5;
  }

  // Notas
  if (notas.length) {
    y += 6; lugar(18); titulo(12.5, OXIDO); doc.text('NOTAS', M, y); y += 5.5;
    for (const n of notas) {
      cuerpo(9); const r = doc.splitTextToSize(n, D - M - 4);
      lugar(r.length * 4.5); doc.setFillColor(NARANJA); doc.circle(M + .8, y - 1.1, .55, 'F');
      cuerpo(9); r.forEach(x => { doc.text(x, M + 4, y); y += 4.5; }); y += .6;
    }
  }

  // Pie
  y += 4; lugar(24);
  doc.setFillColor(NEGRO); doc.rect(M, y, D - M, 24, 'F');
  titulo(18, '#FFFFFF'); doc.text(estudio.nombre.toUpperCase(), M + 6, y + 9.5);
  cuerpo(8.6, '#D9D3CE'); doc.text(estudio.direccion, M + 6, y + 14.8); doc.text('CUIT ' + estudio.cuit, M + 6, y + 19.2);
  let x = D - 6;
  [...estudio.contactos].reverse().forEach((c, n) => {
    if (n) { cuerpo(8.6, '#FFFFFF'); doc.text(' · ', x, y + 8.6, { align: 'right' }); x -= doc.getTextWidth(' · '); }
    cuerpo(8.6, '#FFFFFF'); doc.text(' ' + c.tel, x, y + 8.6, { align: 'right' }); x -= doc.getTextWidth(' ' + c.tel);
    cuerpo(8.6, NARANJA, 'bold'); doc.text(c.nombre, x, y + 8.6, { align: 'right' }); x -= doc.getTextWidth(c.nombre);
  });
  cuerpo(8.6, '#FFFFFF'); doc.text(estudio.mail, D - 6, y + 13.8, { align: 'right' }); doc.text(estudio.redes, D - 6, y + 19, { align: 'right' });

  const hojas = doc.getNumberOfPages();
  if (hojas > 1) for (let h = 1; h <= hojas; h++) { doc.setPage(h); cuerpo(8, GRIS); doc.text(`${h} / ${hojas}`, D, ALTO - 8, { align: 'right' }); }
  return doc;
}

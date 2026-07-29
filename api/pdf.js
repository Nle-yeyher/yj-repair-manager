// ============================================
// YJ Repair Manager - Generación de PDFs
// (Orden de reparación y Factura, ambos descargables)
// ============================================
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const AZUL = rgb(0x25 / 255, 0x63 / 255, 0xeb / 255);
const AZUL_OSCURO = rgb(0x1e / 255, 0x3a / 255, 0x8a / 255);
const GRIS = rgb(0.4, 0.4, 0.4);
const GRIS_CLARO = rgb(0.94, 0.95, 0.97);
const GRIS_LINEA = rgb(0.82, 0.84, 0.88);
const NEGRO = rgb(0.13, 0.13, 0.15);
const BLANCO = rgb(1, 1, 1);
const ROJO = rgb(0.86, 0.15, 0.15);
const VERDE = rgb(0.09, 0.55, 0.35);

const ANCHO_PAGINA = 595;
const ALTO_PAGINA = 842;
const MARGEN = 48;
const ANCHO_UTIL = ANCHO_PAGINA - MARGEN * 2;

function pesos(v) {
  return '$' + Number(v || 0).toLocaleString('es-CO');
}

function fecha(d) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });
}

async function obtenerConfiguracion(pool) {
  const [[config]] = await pool.query('SELECT * FROM configuracion WHERE id = 1');
  return config || { nombre_negocio: 'YJ Repair Manager' };
}

async function obtenerReparacionCompleta(pool, id) {
  const [[reparacion]] = await pool.query(
    `SELECT r.*, c.nombre AS cliente_nombre, c.cedula AS cliente_cedula,
            c.telefono AS cliente_telefono, c.direccion AS cliente_direccion
     FROM reparaciones r JOIN clientes c ON c.id = r.cliente_id
     WHERE r.id = ?`,
    [id]
  );
  if (!reparacion) return null;

  const [detalle] = await pool.query('SELECT * FROM detalle_reparacion WHERE reparacion_id = ?', [id]);
  return { reparacion, detalle };
}

// ============================================
// Helpers de dibujo reutilizables
// ============================================

// Texto alineado a la derecha (para montos)
function drawTextRight(page, text, { xRight, y, size, font, color = NEGRO }) {
  const ancho = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: xRight - ancho, y, size, font, color });
}

// Encabezado de color con el nombre del negocio + datos de contacto
function dibujarEncabezado(page, fonts, config, titulo, numero) {
  const alturaBanda = 84;
  page.drawRectangle({ x: 0, y: ALTO_PAGINA - alturaBanda, width: ANCHO_PAGINA, height: alturaBanda, color: AZUL_OSCURO });

  page.drawText(config.nombre_negocio || 'YJ Repair Manager', {
    x: MARGEN, y: ALTO_PAGINA - 36, size: 19, font: fonts.bold, color: BLANCO,
  });

  const datosContacto = [config.nit && `NIT ${config.nit}`, config.direccion, config.telefono && `Tel. ${config.telefono}`]
    .filter(Boolean).join('   ·   ');
  if (datosContacto) {
    page.drawText(datosContacto, { x: MARGEN, y: ALTO_PAGINA - 54, size: 9, font: fonts.regular, color: rgb(0.85, 0.88, 0.97) });
  }

  // Bloque del título / número a la derecha, dentro de la banda
  const tituloAncho = fonts.bold.widthOfTextAtSize(titulo, 12);
  page.drawText(titulo, { x: ANCHO_PAGINA - MARGEN - tituloAncho, y: ALTO_PAGINA - 34, size: 12, font: fonts.bold, color: BLANCO });
  const numeroAncho = fonts.bold.widthOfTextAtSize(numero, 15);
  page.drawText(numero, { x: ANCHO_PAGINA - MARGEN - numeroAncho, y: ALTO_PAGINA - 52, size: 15, font: fonts.bold, color: rgb(0.72, 0.82, 1) });

  return ALTO_PAGINA - alturaBanda - 28; // y donde continúa el contenido
}

// Caja con título + pares label/valor en dos columnas (altura automática)
function dibujarCajaDatos(page, fonts, y, titulo, pares) {
  const filas = Math.ceil(pares.length / 2);
  const alturaCaja = 30 + filas * 15 + 8;

  page.drawRectangle({
    x: MARGEN, y: y - alturaCaja, width: ANCHO_UTIL, height: alturaCaja,
    color: GRIS_CLARO, borderColor: GRIS_LINEA, borderWidth: 1,
  });
  page.drawText(titulo, { x: MARGEN + 12, y: y - 16, size: 9, font: fonts.bold, color: AZUL_OSCURO });

  let filaY = y - 32;
  const colAncho = ANCHO_UTIL / 2;
  pares.forEach(([label, valor], i) => {
    const col = i % 2;
    const fila = Math.floor(i / 2);
    const x = MARGEN + 12 + col * colAncho;
    const yFila = filaY - fila * 15;
    page.drawText(label, { x, y: yFila, size: 8.5, font: fonts.bold, color: GRIS });
    page.drawText(String(valor ?? '-'), { x: x + 68, y: yFila, size: 9, font: fonts.regular, color: NEGRO, maxWidth: colAncho - 78 });
  });

  return y - alturaCaja - 18;
}

// Tabla de servicios con encabezado de color y filas alternadas
function dibujarTablaServicios(page, fonts, y, detalle) {
  const colServicio = MARGEN + 10;
  const colCantidadRight = MARGEN + ANCHO_UTIL - 150;
  const colPrecioRight = MARGEN + ANCHO_UTIL - 80;
  const colSubtotalRight = MARGEN + ANCHO_UTIL - 8;
  const altoFila = 20;
  const altoEncabezado = 24;

  page.drawText('Servicios aplicados', { x: MARGEN, y: y + 4, size: 9.5, font: fonts.bold, color: AZUL_OSCURO });
  y -= 12;

  // Encabezado tabla
  page.drawRectangle({ x: MARGEN, y: y - altoEncabezado, width: ANCHO_UTIL, height: altoEncabezado, color: AZUL_OSCURO });
  page.drawText('DESCRIPCIÓN', { x: colServicio, y: y - 16, size: 8.5, font: fonts.bold, color: BLANCO });
  drawTextRight(page, 'CANT.', { xRight: colCantidadRight, y: y - 16, size: 8.5, font: fonts.bold, color: BLANCO });
  drawTextRight(page, 'V. UNITARIO', { xRight: colPrecioRight, y: y - 16, size: 8.5, font: fonts.bold, color: BLANCO });
  drawTextRight(page, 'SUBTOTAL', { xRight: colSubtotalRight, y: y - 16, size: 8.5, font: fonts.bold, color: BLANCO });
  y -= altoEncabezado;

  if (detalle.length === 0) {
    page.drawRectangle({ x: MARGEN, y: y - altoFila, width: ANCHO_UTIL, height: altoFila, borderColor: GRIS_LINEA, borderWidth: 1 });
    page.drawText('Sin servicios facturados aún', { x: colServicio, y: y - 14, size: 8.5, font: fonts.italic, color: GRIS });
    return y - altoFila;
  }

  detalle.forEach((d, i) => {
    if (i % 2 === 1) {
      page.drawRectangle({ x: MARGEN, y: y - altoFila, width: ANCHO_UTIL, height: altoFila, color: GRIS_CLARO });
    }
    page.drawText(d.nombre_servicio, { x: colServicio, y: y - 14, size: 9, font: fonts.regular, color: NEGRO, maxWidth: 260 });
    drawTextRight(page, String(d.cantidad), { xRight: colCantidadRight, y: y - 14, size: 9, font: fonts.regular, color: NEGRO });
    drawTextRight(page, pesos(d.precio_cobrado), { xRight: colPrecioRight, y: y - 14, size: 9, font: fonts.regular, color: NEGRO });
    drawTextRight(page, pesos(d.precio_cobrado * d.cantidad), { xRight: colSubtotalRight, y: y - 14, size: 9, font: fonts.bold, color: NEGRO });
    y -= altoFila;
  });

  page.drawLine({ start: { x: MARGEN, y }, end: { x: MARGEN + ANCHO_UTIL, y }, thickness: 1, color: GRIS_LINEA });

  return y;
}

// Caja de totales alineada a la derecha
function dibujarCajaTotales(page, fonts, y, r) {
  const anchoCaja = 230;
  const xCaja = MARGEN + ANCHO_UTIL - anchoCaja;
  const alturaCaja = 92;
  const xEtiqueta = xCaja + 14;
  const xValorRight = xCaja + anchoCaja - 14;

  page.drawRectangle({ x: xCaja, y: y - alturaCaja, width: anchoCaja, height: alturaCaja, borderColor: GRIS_LINEA, borderWidth: 1 });

  let fy = y - 20;
  const fila = (label, valor, opts = {}) => {
    page.drawText(label, { x: xEtiqueta, y: fy, size: opts.size || 9.5, font: opts.bold ? fonts.bold : fonts.regular, color: opts.color || NEGRO });
    drawTextRight(page, pesos(valor), { xRight: xValorRight, y: fy, size: opts.size || 9.5, font: opts.bold ? fonts.bold : fonts.regular, color: opts.color || NEGRO });
    fy -= 20;
  };

  fila('Subtotal', r.subtotal);
  fila('Abonado', r.abono);
  page.drawLine({ start: { x: xEtiqueta, y: fy + 8 }, end: { x: xValorRight, y: fy + 8 }, thickness: 0.7, color: GRIS_LINEA });
  fy -= 4;
  fila('Total', r.total, { bold: true, size: 11, color: AZUL_OSCURO });
  fila('Saldo pendiente', r.saldo, { bold: true, size: 11, color: Number(r.saldo) > 0 ? ROJO : VERDE });

  return y - alturaCaja - 20;
}

function dibujarPie(page, fonts, config) {
  page.drawLine({ start: { x: MARGEN, y: 60 }, end: { x: ANCHO_PAGINA - MARGEN, y: 60 }, thickness: 0.7, color: GRIS_LINEA });
  if (config.mensaje_garantia) {
    page.drawText(config.mensaje_garantia, { x: MARGEN, y: 44, size: 8, font: fonts.italic, color: GRIS, maxWidth: ANCHO_UTIL });
  }
  page.drawText('Generado por YJ Repair Manager', { x: MARGEN, y: 28, size: 7.5, font: fonts.regular, color: rgb(0.65, 0.65, 0.68) });
}

// ============================================
// PDF: Orden de reparación
// ============================================
async function generarOrdenPDF(pool, reparacionId) {
  const datos = await obtenerReparacionCompleta(pool, reparacionId);
  if (!datos) throw new Error('Reparación no encontrada');
  const { reparacion: r, detalle } = datos;
  const config = await obtenerConfiguracion(pool);

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([ANCHO_PAGINA, ALTO_PAGINA]);
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
  };

  let y = dibujarEncabezado(page, fonts, config, 'ORDEN DE REPARACIÓN', r.numero_orden);

  y = dibujarCajaDatos(page, fonts, y, 'DATOS DEL CLIENTE', [
    ['Cliente', r.cliente_nombre],
    ['Fecha ingreso', fecha(r.fecha_ingreso)],
    ['Cédula', r.cliente_cedula],
    ['Estado', r.estado],
    ['Teléfono', r.cliente_telefono],
  ]);

  y = dibujarCajaDatos(page, fonts, y, 'DATOS DEL EQUIPO', [
    ['Tipo', r.tipo_equipo],
    ['Serial', r.serial],
    ['Marca', r.marca],
    ['Accesorios', r.accesorios],
    ['Modelo', r.modelo],
  ]);

  if (r.observaciones) {
    page.drawText('OBSERVACIONES', { x: MARGEN, y, size: 9, font: fonts.bold, color: AZUL_OSCURO });
    y -= 14;
    page.drawText(r.observaciones, { x: MARGEN, y, size: 9, font: fonts.regular, color: NEGRO, maxWidth: ANCHO_UTIL });
    y -= 26;
  }

  if (detalle.length > 0) {
    dibujarTablaServicios(page, fonts, y, detalle);
  }

  dibujarPie(page, fonts, config);

  return pdf.save();
}

// ============================================
// PDF: Factura
// ============================================
async function generarFacturaPDF(pool, reparacionId) {
  const datos = await obtenerReparacionCompleta(pool, reparacionId);
  if (!datos) throw new Error('Reparación no encontrada');
  const { reparacion: r, detalle } = datos;
  const config = await obtenerConfiguracion(pool);
  const numeroFactura = 'FAC-' + String(r.numero_orden).replace('OR-', '');

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([ANCHO_PAGINA, ALTO_PAGINA]);
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
  };

  let y = dibujarEncabezado(page, fonts, config, 'FACTURA DE VENTA', numeroFactura);

  y = dibujarCajaDatos(page, fonts, y, 'DATOS DEL CLIENTE', [
    ['Cliente', r.cliente_nombre],
    ['Orden de trabajo', r.numero_orden],
    ['Cédula', r.cliente_cedula],
    ['Fecha', fecha(new Date())],
    ['Dirección', r.cliente_direccion],
  ]);

  y -= 6;
  y = dibujarTablaServicios(page, fonts, y, detalle);
  y -= 16;
  y = dibujarCajaTotales(page, fonts, y, r);

  dibujarPie(page, fonts, config);

  return pdf.save();
}

module.exports = { generarOrdenPDF, generarFacturaPDF };
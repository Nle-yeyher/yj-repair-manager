// ============================================
// YJ Repair Manager - Lógica de la Factura Final
// ============================================
function pesosFactura(v) { return '$' + Number(v).toLocaleString('es-CO'); }

async function cargarFactura() {
  const id = new URLSearchParams(window.location.search).get('id');
  const hoja = document.getElementById('hojaFactura');

  if (!id) {
    hoja.innerHTML = '<p style="color:var(--peligro);">No se especificó ninguna reparación.</p>';
    return;
  }

  try {
    const [respRep, respConfig] = await Promise.all([
      fetch(`/api/reparaciones/${id}`, { credentials: 'include' }),
      fetch('/api/configuracion/publica', { credentials: 'include' }),
    ]);

    document.getElementById('btnDescargarFacturaPDF').href = `/api/reparaciones/${id}/pdf/factura`;

    if (!respRep.ok) {
      hoja.innerHTML = '<p style="color:var(--peligro);">No se pudo cargar esta reparación.</p>';
      return;
    }

    const { reparacion: r, detalle, pagos } = await respRep.json();
    const negocio = await respConfig.json();

    const numeroFactura = 'FAC-' + r.numero_orden.replace('OR-', '');
    const fechaHoy = new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });

    hoja.innerHTML = `
      <div class="factura-encabezado">
        <div class="factura-negocio">
          <h1>${negocio?.nombre_negocio || 'YJ Repair'}</h1>
          ${negocio?.nit ? `<p>NIT: ${negocio.nit}</p>` : ''}
          ${negocio?.direccion ? `<p>${negocio.direccion}</p>` : ''}
          ${negocio?.telefono ? `<p>Tel: ${negocio.telefono}</p>` : ''}
        </div>
        <div class="factura-numero">
          <div class="etiqueta">Factura</div>
          <div class="numero">${numeroFactura}</div>
          <p style="font-size:12px; color:var(--texto-suave); margin-top:4px;">Fecha: ${fechaHoy}</p>
          <p style="font-size:12px; color:var(--texto-suave);">Orden de trabajo: ${r.numero_orden}</p>
        </div>
      </div>

      <div class="factura-datos">
        <div class="bloque">
          <h3>Cliente</h3>
          <p><strong>${r.cliente_nombre}</strong></p>
          <p>Cédula: ${r.cliente_cedula}</p>
          <p>Tel: ${r.cliente_telefono || '-'}</p>
          <p>${r.cliente_direccion || ''}</p>
        </div>
        <div class="bloque">
          <h3>Equipo</h3>
          <p><strong>${r.tipo_equipo}</strong> ${r.marca || ''} ${r.modelo || ''}</p>
          <p>Serial: ${r.serial || '-'}</p>
          <p>Estado: ${r.estado}</p>
        </div>
      </div>

      <table class="tabla-datos">
        <thead><tr><th>Descripción del servicio</th><th style="text-align:center;">Cant.</th><th style="text-align:right;">Vr. Unitario</th><th style="text-align:right;">Subtotal</th></tr></thead>
        <tbody>
          ${detalle.length ? detalle.map(d => `
            <tr>
              <td>${d.nombre_servicio}</td>
              <td style="text-align:center;">${d.cantidad}</td>
              <td style="text-align:right;">${pesosFactura(d.precio_cobrado)}</td>
              <td style="text-align:right;">${pesosFactura(d.precio_cobrado * d.cantidad)}</td>
            </tr>
          `).join('') : '<tr><td colspan="4" style="text-align:center; color:var(--texto-suave);">Sin servicios facturados aún</td></tr>'}
        </tbody>
      </table>

      <div class="factura-totales">
        <div class="fila"><span>Subtotal</span><span>${pesosFactura(r.subtotal)}</span></div>
        <div class="fila total"><span>Total</span><span>${pesosFactura(r.total)}</span></div>
        <div class="fila"><span>Abonado</span><span>${pesosFactura(r.abono)}</span></div>
        <div class="fila saldo"><span>Saldo pendiente</span><span>${pesosFactura(r.saldo)}</span></div>
      </div>

      ${pagos.length ? `
        <div style="margin-top:24px;">
          <h3 style="font-size:13px; text-transform:uppercase; color:var(--texto-suave); margin-bottom:8px;">Historial de abonos</h3>
          <table class="tabla-datos">
            <thead><tr><th>Fecha</th><th>Método</th><th style="text-align:right;">Monto</th></tr></thead>
            <tbody>
              ${pagos.map(p => `
                <tr>
                  <td>${new Date(p.fecha_pago).toLocaleDateString('es-CO')}</td>
                  <td>${p.metodo_pago || '-'}</td>
                  <td style="text-align:right;">${pesosFactura(p.monto)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}

      <div class="factura-firmas">
        <div>Firma del cliente</div>
        <div>Firma del técnico</div>
      </div>

      ${negocio?.mensaje_garantia ? `<div class="factura-pie">${negocio.mensaje_garantia}</div>` : ''}
    `;
  } catch (error) {
    hoja.innerHTML = '<p style="color:var(--peligro);">Ocurrió un error al generar la factura.</p>';
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const usuario = await protegerPagina();
  if (usuario) cargarFactura();
});

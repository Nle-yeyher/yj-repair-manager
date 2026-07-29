// ============================================
// YJ Repair Manager - Lógica de Facturación y Pagos
// ============================================
function pesosFact(v) { return '$' + Number(v).toLocaleString('es-CO'); }

async function cargarFacturacion() {
  const cuerpo = document.getElementById('cuerpoTablaFacturacion');
  try {
    const respuesta = await fetch('/api/reparaciones', { credentials: 'include' });
    const todas = await respuesta.json();
    const facturables = todas
      .filter(r => Number(r.total) > 0)
      .sort((a, b) => b.saldo - a.saldo || new Date(b.fecha_ingreso) - new Date(a.fecha_ingreso));

    if (facturables.length === 0) {
      cuerpo.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--texto-suave);">Aún no hay órdenes con servicios facturados</td></tr>';
      return;
    }

    cuerpo.innerHTML = facturables.map(r => `
      <tr>
        <td style="cursor:pointer;" onclick="window.location.href='reparaciones.html?id=${r.id}'"><strong>${r.numero_orden}</strong></td>
        <td>${r.cliente_nombre}</td>
        <td><span class="badge badge-proceso">${r.estado}</span></td>
        <td>${pesosFact(r.total)}</td>
        <td>${pesosFact(r.abono)}</td>
        <td style="color:${Number(r.saldo) > 0 ? 'var(--peligro)' : 'var(--exito)'}; font-weight:600;">${Number(r.saldo) > 0 ? pesosFact(r.saldo) : 'Pagado'}</td>
        <td>
          <button class="btn btn-secundario" style="padding:6px 10px;" onclick="window.location.href='reparaciones.html?id=${r.id}'" title="Ver ficha / registrar abono"><i class="fa-solid fa-eye"></i></button>
          <button class="btn btn-primario" style="padding:6px 10px;" onclick="window.open('factura.html?id=${r.id}', '_blank')" title="Ver factura"><i class="fa-solid fa-file-invoice"></i></button>
          <button class="btn btn-primario" style="padding:6px 10px;" onclick="window.open('/api/reparaciones/${r.id}/pdf/factura', '_blank')" title="Descargar factura PDF"><i class="fa-solid fa-file-pdf"></i></button>
        </td>
      </tr>
    `).join('');
  } catch (error) {
    cuerpo.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--peligro);">Error al cargar</td></tr>';
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  await protegerPagina();
  cargarFacturacion();
});

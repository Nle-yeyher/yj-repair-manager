// ============================================
// YJ Repair Manager - Lógica de Reparaciones
// ============================================
let usuarioActualGlobalRep = null;
let configuracionNegocio = null;
let serviciosActivosCache = [];
let reparacionAbiertaId = null;

const ESTADOS = ['Recibido', 'En diagnóstico', 'En reparación', 'Esperando aprobación', 'Reparado', 'Entregado', 'Cancelado'];

function pesos(v) { return '$' + Number(v).toLocaleString('es-CO'); }

function badgeClaseEstado(estado) {
  if (estado === 'Entregado' || estado === 'Reparado') return 'badge-listo';
  if (estado === 'Cancelado') return 'badge-cancelado';
  if (estado === 'Recibido') return 'badge-recibido';
  return 'badge-proceso';
}

// ===== LISTADO =====
async function cargarReparaciones() {
  const cuerpo = document.getElementById('cuerpoTablaReparaciones');
  cuerpo.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--texto-suave);">Cargando...</td></tr>';

  const buscar = document.getElementById('inputBuscarRep').value.trim();
  const estado = document.getElementById('filtroEstado').value;
  const params = new URLSearchParams();
  if (buscar) params.set('buscar', buscar);
  if (estado) params.set('estado', estado);

  const fechaDesde = document.getElementById('filtroFechaDesde')?.value;
  const fechaHasta = document.getElementById('filtroFechaHasta')?.value;
  const tipoEquipo = document.getElementById('filtroTipoEquipo')?.value.trim();
  const saldo = document.getElementById('filtroSaldo')?.value;
  const empleado = document.getElementById('filtroEmpleado')?.value;
  if (fechaDesde) params.set('fecha_desde', fechaDesde);
  if (fechaHasta) params.set('fecha_hasta', fechaHasta);
  if (tipoEquipo) params.set('tipo_equipo', tipoEquipo);
  if (saldo) params.set('saldo', saldo);
  if (empleado) params.set('usuario_id', empleado);

  try {
    const respuesta = await fetch(`/api/reparaciones?${params}`, { credentials: 'include' });
    const lista = await respuesta.json();

    if (lista.length === 0) {
      cuerpo.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--texto-suave);">No hay reparaciones registradas</td></tr>';
      return;
    }

    cuerpo.innerHTML = lista.map(r => `
      <tr style="cursor:pointer;" onclick="abrirDetalle(${r.id})">
        <td><strong>${r.numero_orden}</strong></td>
        <td>${r.cliente_nombre}</td>
        <td>${r.tipo_equipo} ${r.marca || ''}</td>
        <td><span class="badge ${badgeClaseEstado(r.estado)}">${r.estado}</span></td>
        <td>${new Date(r.fecha_ingreso).toLocaleDateString('es-CO')}</td>
        <td>${pesos(r.saldo)}</td>
        <td>${r.atendido_por}</td>
        <td class="no-imprimir"><button class="btn btn-secundario" style="padding:6px 10px;"><i class="fa-solid fa-eye"></i></button></td>
      </tr>
    `).join('');
  } catch (error) {
    cuerpo.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--peligro);">Error al cargar</td></tr>';
  }
}

// ===== BÚSQUEDA DE CLIENTE POR CÉDULA (autocompleta o deja campos listos para crear) =====
async function buscarClientePorCedula() {
  const cedula = document.getElementById('campoClienteCedula').value.trim();
  const aviso = document.getElementById('avisoClienteEncontrado');
  aviso.style.display = 'none';
  if (!cedula) return;

  try {
    const respuesta = await fetch(`/api/clientes?buscar=${encodeURIComponent(cedula)}`, { credentials: 'include' });
    const clientes = await respuesta.json();
    const encontrado = clientes.find(c => c.cedula === cedula);

    if (encontrado) {
      document.getElementById('campoClienteNombre').value = encontrado.nombre;
      document.getElementById('campoClienteTelefono').value = encontrado.telefono || '';
      document.getElementById('campoClienteWhatsapp').value = encontrado.whatsapp || '';
      document.getElementById('campoClienteCorreo').value = encontrado.correo || '';
      document.getElementById('campoClienteDireccion').value = encontrado.direccion || '';
      aviso.style.display = 'inline';
    }
  } catch (error) {
    // Si falla la búsqueda simplemente se deja que el empleado digite los datos
  }
}

// ===== DETALLE DE UNA REPARACIÓN =====
async function abrirDetalle(id) {
  reparacionAbiertaId = id;
  document.getElementById('contenidoDetalle').innerHTML = 'Cargando...';
  document.getElementById('modalDetalle').classList.add('activo');
  await pintarDetalle();
}

async function pintarDetalle() {
  const [respRep, respServicios] = await Promise.all([
    fetch(`/api/reparaciones/${reparacionAbiertaId}`, { credentials: 'include' }),
    fetch('/api/servicios', { credentials: 'include' }),
  ]);
  const datos = await respRep.json();
  const todosServicios = await respServicios.json();

  const { reparacion: r, detalle, pagos } = datos;

  // Solo se ofrecen los servicios de la categoría que corresponde al equipo (computador/celular)
  const categoriaEquipo = /cel|movil|móvil|smartphone/i.test(r.tipo_equipo) ? 'celular' : 'computador';
  serviciosActivosCache = todosServicios.filter(s => s.estado === 'activo' && s.categoria === categoriaEquipo);

  document.getElementById('btnDescargarOrdenPDF').href = `/api/reparaciones/${reparacionAbiertaId}/pdf/orden`;
  document.getElementById('btnDescargarFacturaPDF').href = `/api/reparaciones/${reparacionAbiertaId}/pdf/factura`;
  document.getElementById('btnDescargarFacturaPDF').style.display = Number(r.total) > 0 ? '' : 'none';

  const opcionesEstado = ESTADOS.map(e => `<option value="${e}" ${e === r.estado ? 'selected' : ''}>${e}</option>`).join('');

  // Checklist de servicios: los ya agregados aparecen marcados y deshabilitados
  const idsYaAgregados = new Set(detalle.map(d => d.servicio_id));
  const checklistServicios = serviciosActivosCache.map(s => `
    <label style="display:flex; align-items:center; gap:8px; padding:8px 10px; border:1px solid var(--borde); border-radius:8px; ${idsYaAgregados.has(s.id) ? 'opacity:0.5;' : 'cursor:pointer;'}">
      <input type="checkbox" class="check-servicio" value="${s.id}" data-nombre="${s.nombre}" ${idsYaAgregados.has(s.id) ? 'disabled' : ''}>
      <span style="flex:1;">${s.nombre}</span>
      <span style="color:var(--texto-suave); font-size:13px;">${pesos(s.precio)}</span>
    </label>
  `).join('') || '<p style="color:var(--texto-suave);">No hay servicios activos para esta categoría de equipo.</p>';

  document.getElementById('contenidoDetalle').innerHTML = `
    <div id="areaImprimible">
      <div style="text-align:center; margin-bottom:16px;">
        <h2 style="color:var(--azul-oscuro);">${configuracionNegocio?.nombre_negocio || 'YJ Repair'}</h2>
        <p style="font-size:13px; color:var(--texto-suave);">
          ${configuracionNegocio?.nit ? 'NIT: ' + configuracionNegocio.nit : ''}
          ${configuracionNegocio?.telefono ? ' · Tel: ' + configuracionNegocio.telefono : ''}
          ${configuracionNegocio?.direccion ? ' · ' + configuracionNegocio.direccion : ''}
        </p>
      </div>

      <h3 style="margin-bottom:8px;">Orden ${r.numero_orden}</h3>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:14px; margin-bottom:16px;">
        <div><strong>Cliente:</strong> ${r.cliente_nombre}</div>
        <div><strong>Cédula:</strong> ${r.cliente_cedula}</div>
        <div><strong>Teléfono:</strong> ${r.cliente_telefono || '-'}</div>
        <div><strong>Fecha ingreso:</strong> ${new Date(r.fecha_ingreso).toLocaleDateString('es-CO')}</div>
        <div><strong>Equipo:</strong> ${r.tipo_equipo} ${r.marca || ''} ${r.modelo || ''}</div>
        <div><strong>Serial:</strong> ${r.serial || '-'}</div>
        <div style="grid-column:1/-1;"><strong>Accesorios:</strong> ${r.accesorios || '-'}</div>
        <div style="grid-column:1/-1;"><strong>Observaciones:</strong> ${r.observaciones || '-'}</div>
        ${usuarioActualGlobalRep && usuarioActualGlobalRep.rol === 'administrador' ? `<div class="no-imprimir" style="grid-column:1/-1;"><strong>Atendido por:</strong> ${r.atendido_por || '-'}</div>` : ''}
      </div>

      <h4 style="margin-bottom:8px;">Servicios aplicados</h4>
      <table class="tabla-datos" style="margin-bottom:16px;">
        <thead><tr><th>Servicio</th><th>Cant.</th><th>Precio</th><th class="no-imprimir"></th></tr></thead>
        <tbody>
          ${detalle.map(d => `
            <tr>
              <td>${d.nombre_servicio}</td>
              <td>${d.cantidad}</td>
              <td>${pesos(d.precio_cobrado * d.cantidad)}</td>
              <td class="no-imprimir">${usuarioActualGlobalRep && usuarioActualGlobalRep.rol === 'empleado' ? `<button class="btn btn-peligro" style="padding:4px 8px;" onclick="quitarServicio(${d.id})"><i class="fa-solid fa-xmark"></i></button>` : ''}</td>
            </tr>
          `).join('') || '<tr><td colspan="4" style="color:var(--texto-suave);">Sin servicios agregados</td></tr>'}
        </tbody>
      </table>

      <div style="text-align:right; font-size:14px; margin-bottom:16px;">
        <div><strong>Subtotal:</strong> ${pesos(r.subtotal)}</div>
        <div><strong>Total:</strong> ${pesos(r.total)}</div>
        <div><strong>Abonado:</strong> ${pesos(r.abono)}</div>
        <div style="font-size:16px; color:var(--azul-oscuro);"><strong>Saldo pendiente: ${pesos(r.saldo)}</strong></div>
      </div>

      ${configuracionNegocio?.mensaje_garantia ? `<p style="font-size:12px; color:var(--texto-suave); border-top:1px solid var(--borde); padding-top:10px;">${configuracionNegocio.mensaje_garantia}</p>` : ''}
    </div>

    <div class="no-imprimir" style="border-top:1px solid var(--borde); margin-top:16px; padding-top:16px;">
      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:16px;">
        <div class="campo-formulario" style="flex:1; min-width:180px; margin-bottom:0;">
          <label>Estado</label>
          <select id="selectEstadoDetalle">${opcionesEstado}</select>
        </div>
        <div style="display:flex; align-items:flex-end;">
          <button class="btn btn-primario" onclick="guardarEstado()">Guardar estado</button>
        </div>
      </div>

      ${usuarioActualGlobalRep && usuarioActualGlobalRep.rol === 'empleado' ? `
        <h4 style="margin-bottom:8px;">Marca lo que se le hizo al equipo</h4>
        <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px; max-height:220px; overflow-y:auto;">
          ${checklistServicios}
        </div>
        <div style="display:flex; justify-content:flex-end; margin-bottom:24px;">
          <button class="btn btn-primario" onclick="agregarServiciosSeleccionados()"><i class="fa-solid fa-check"></i> Añadir a la factura</button>
        </div>

        <h4 style="margin-bottom:8px;">Registrar abono</h4>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <input type="number" id="montoAbono" placeholder="Monto en COP" style="flex:1; min-width:150px; padding:10px; border:1px solid var(--borde); border-radius:8px;">
          <input type="text" id="metodoAbono" placeholder="Método (efectivo, transferencia...)" style="flex:1; min-width:150px; padding:10px; border:1px solid var(--borde); border-radius:8px;">
          <button class="btn btn-exito" onclick="registrarAbono()">Registrar abono</button>
        </div>
      ` : `
        <p style="color:var(--texto-suave); font-size:13px;">Agregar servicios y registrar abonos es una tarea del empleado a cargo de la reparación.</p>
      `}
    </div>
  `;
}

async function guardarEstado() {
  const estado = document.getElementById('selectEstadoDetalle').value;
  const fechaEntrega = estado === 'Entregado' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null;
  await fetch(`/api/reparaciones/${reparacionAbiertaId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ estado, fecha_entrega: fechaEntrega }),
  });
  pintarDetalle();
  cargarReparaciones();
}

// Agrega TODOS los servicios marcados en el checklist de una sola vez
// y, al terminar, dispara la descarga automática de la factura actualizada.
async function agregarServiciosSeleccionados() {
  const marcados = Array.from(document.querySelectorAll('.check-servicio:checked'))
    .map(chk => ({ servicio_id: chk.value, cantidad: 1 }));

  if (marcados.length === 0) {
    alert('Marca al menos un servicio para añadir a la factura');
    return;
  }

  await fetch(`/api/reparaciones/${reparacionAbiertaId}/servicios/lote`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ servicios: marcados }),
  });
  pintarDetalle();
  cargarReparaciones();
}

async function quitarServicio(detalleId) {
  await fetch(`/api/reparaciones/${reparacionAbiertaId}/servicios/${detalleId}`, {
    method: 'DELETE', credentials: 'include',
  });
  pintarDetalle();
  cargarReparaciones();
}

async function registrarAbono() {
  const monto = Number(document.getElementById('montoAbono').value);
  const metodo_pago = document.getElementById('metodoAbono').value.trim();
  if (!monto || monto <= 0) { alert('Ingresa un monto válido'); return; }

  await fetch(`/api/reparaciones/${reparacionAbiertaId}/pagos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ monto, metodo_pago }),
  });
  pintarDetalle();
  cargarReparaciones();
}

// Carga la lista de empleados para el filtro "Atendido por" (solo admin)
async function cargarEmpleadosFiltro() {
  const select = document.getElementById('filtroEmpleado');
  if (!select) return;
  try {
    const respuesta = await fetch('/api/usuarios', { credentials: 'include' });
    if (!respuesta.ok) return;
    const usuarios = await respuesta.json();
    select.innerHTML = '<option value="">Todos los empleados</option>' +
      usuarios.map(u => `<option value="${u.id}">${u.nombre}</option>`).join('');
  } catch (error) {
    // Si falla, se deja solo la opción "Todos"
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  usuarioActualGlobalRep = await protegerPagina();

  try {
    const respConfig = await fetch('/api/configuracion/publica', { credentials: 'include' });
    configuracionNegocio = await respConfig.json();
  } catch (e) { configuracionNegocio = null; }

  cargarReparaciones();

  if (usuarioActualGlobalRep && usuarioActualGlobalRep.rol === 'administrador') {
    document.getElementById('btnNuevaReparacion').style.display = 'none';
    cargarEmpleadosFiltro();
  }

  const idURL = new URLSearchParams(window.location.search).get('id');
  if (idURL) abrirDetalle(Number(idURL));

  document.getElementById('inputBuscarRep').addEventListener('input', cargarReparaciones);
  document.getElementById('filtroEstado').addEventListener('change', cargarReparaciones);

  document.getElementById('btnToggleFiltros').addEventListener('click', () => {
    const panel = document.getElementById('panelFiltrosAvanzados');
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  });
  document.getElementById('btnAplicarFiltros').addEventListener('click', cargarReparaciones);
  document.getElementById('btnLimpiarFiltros').addEventListener('click', () => {
    document.getElementById('filtroFechaDesde').value = '';
    document.getElementById('filtroFechaHasta').value = '';
    document.getElementById('filtroTipoEquipo').value = '';
    document.getElementById('filtroSaldo').value = '';
    if (document.getElementById('filtroEmpleado')) document.getElementById('filtroEmpleado').value = '';
    cargarReparaciones();
  });

  document.getElementById('btnNuevaReparacion').addEventListener('click', () => {
    document.getElementById('formNuevaReparacion').reset();
    document.getElementById('errorNuevaReparacion').style.display = 'none';
    document.getElementById('avisoClienteEncontrado').style.display = 'none';
    document.getElementById('modalNuevaReparacion').classList.add('activo');
  });
  document.getElementById('cerrarModalNueva').addEventListener('click', () => {
    document.getElementById('modalNuevaReparacion').classList.remove('activo');
  });
  document.getElementById('cerrarModalDetalle').addEventListener('click', () => {
    document.getElementById('modalDetalle').classList.remove('activo');
  });
  document.getElementById('btnImprimir').addEventListener('click', () => window.print());
  document.getElementById('btnGenerarFactura').addEventListener('click', () => {
    window.open(`factura.html?id=${reparacionAbiertaId}`, '_blank');
  });
  document.getElementById('campoClienteCedula').addEventListener('blur', buscarClientePorCedula);

  document.getElementById('formNuevaReparacion').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cuerpo = {
      cliente_cedula: document.getElementById('campoClienteCedula').value.trim(),
      cliente_nombre: document.getElementById('campoClienteNombre').value.trim(),
      cliente_telefono: document.getElementById('campoClienteTelefono').value.trim(),
      cliente_whatsapp: document.getElementById('campoClienteWhatsapp').value.trim(),
      cliente_correo: document.getElementById('campoClienteCorreo').value.trim(),
      cliente_direccion: document.getElementById('campoClienteDireccion').value.trim(),
      tipo_equipo: document.getElementById('campoTipoEquipo').value.trim(),
      marca: document.getElementById('campoMarca').value.trim(),
      modelo: document.getElementById('campoModelo').value.trim(),
      serial: document.getElementById('campoSerial').value.trim(),
      accesorios: document.getElementById('campoAccesorios').value.trim(),
      observaciones: document.getElementById('campoObservaciones').value.trim(),
    };
    const errorBox = document.getElementById('errorNuevaReparacion');
    errorBox.style.display = 'none';

    try {
      const respuesta = await fetch('/api/reparaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(cuerpo),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) {
        errorBox.textContent = datos.error || 'Error al registrar la reparación';
        errorBox.style.display = 'block';
        return;
      }
      document.getElementById('modalNuevaReparacion').classList.remove('activo');
      cargarReparaciones();
      abrirDetalle(datos.id);
      // Descarga automática de la orden de reparación en PDF
      window.open(`/api/reparaciones/${datos.id}/pdf/orden`, '_blank');
    } catch (error) {
      errorBox.textContent = 'No se pudo conectar con el servidor';
      errorBox.style.display = 'block';
    }
  });
});

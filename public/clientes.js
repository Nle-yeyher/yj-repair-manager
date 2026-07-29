// ============================================
// YJ Repair Manager - Lógica de Clientes
// ============================================
let usuarioActualGlobal = null;

async function cargarClientes(busqueda = '') {
  const cuerpo = document.getElementById('cuerpoTablaClientes');
  cuerpo.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--texto-suave);">Cargando...</td></tr>';

  try {
    const url = busqueda ? `/api/clientes?buscar=${encodeURIComponent(busqueda)}` : '/api/clientes';
    const respuesta = await fetch(url, { credentials: 'include' });
    const clientes = await respuesta.json();

    if (clientes.length === 0) {
      cuerpo.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--texto-suave);">No se encontraron clientes</td></tr>';
      return;
    }

    cuerpo.innerHTML = clientes.map(c => `
      <tr>
        <td>${c.nombre}</td>
        <td>${c.cedula}</td>
        <td>${c.telefono || '-'}</td>
        <td>${c.whatsapp || '-'}</td>
        <td>${c.correo || '-'}</td>
        <td class="no-imprimir">
          <button class="btn btn-secundario" style="padding:6px 10px;" onclick="verHistorial(${c.id})" title="Ver historial"><i class="fa-solid fa-eye"></i></button>
          <button class="btn btn-secundario" style="padding:6px 10px;" onclick="abrirEditar(${c.id})" title="Editar"><i class="fa-solid fa-pen"></i></button>
          ${usuarioActualGlobal && usuarioActualGlobal.rol === 'administrador'
            ? `<button class="btn btn-peligro" style="padding:6px 10px;" onclick="eliminarCliente(${c.id})" title="Eliminar"><i class="fa-solid fa-trash"></i></button>`
            : ''}
        </td>
      </tr>
    `).join('');
  } catch (error) {
    cuerpo.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--peligro);">Error al cargar los clientes</td></tr>';
  }
}

let clientesCache = [];

async function abrirEditar(id) {
  const respuesta = await fetch(`/api/clientes/${id}`, { credentials: 'include' });
  const datos = await respuesta.json();
  const c = datos.cliente;

  document.getElementById('tituloModalCliente').textContent = 'Editar cliente';
  document.getElementById('clienteId').value = c.id;
  document.getElementById('campoNombre').value = c.nombre;
  document.getElementById('campoCedula').value = c.cedula;
  document.getElementById('campoTelefono').value = c.telefono || '';
  document.getElementById('campoWhatsapp').value = c.whatsapp || '';
  document.getElementById('campoCorreo').value = c.correo || '';
  document.getElementById('campoDireccion').value = c.direccion || '';
  document.getElementById('errorCliente').style.display = 'none';
  document.getElementById('modalCliente').classList.add('activo');
}

async function verHistorial(id) {
  const respuesta = await fetch(`/api/clientes/${id}`, { credentials: 'include' });
  const datos = await respuesta.json();

  document.getElementById('tituloHistorial').textContent = `Historial de ${datos.cliente.nombre}`;

  const contenedor = document.getElementById('contenidoHistorial');
  if (datos.historial.length === 0) {
    contenedor.innerHTML = '<p style="color:var(--texto-suave);">Este cliente aún no tiene reparaciones registradas.</p>';
  } else {
    contenedor.innerHTML = `
      <table class="tabla-datos">
        <thead><tr><th>N° Orden</th><th>Equipo</th><th>Estado</th><th>Fecha</th><th>Saldo</th></tr></thead>
        <tbody>
          ${datos.historial.map(r => `
            <tr>
              <td>${r.numero_orden}</td>
              <td>${r.tipo_equipo} ${r.marca || ''} ${r.modelo || ''}</td>
              <td><span class="badge badge-proceso">${r.estado}</span></td>
              <td>${new Date(r.fecha_ingreso).toLocaleDateString('es-CO')}</td>
              <td>$${Number(r.saldo).toLocaleString('es-CO')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  document.getElementById('modalHistorial').classList.add('activo');
}

async function eliminarCliente(id) {
  if (!confirm('¿Seguro que deseas eliminar este cliente? Esta acción no se puede deshacer.')) return;
  try {
    const respuesta = await fetch(`/api/clientes/${id}`, { method: 'DELETE', credentials: 'include' });
    const datos = await respuesta.json();
    if (!respuesta.ok) {
      alert(datos.error || 'No se pudo eliminar el cliente');
      return;
    }
    cargarClientes();
  } catch (error) {
    alert('Error al eliminar el cliente');
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  usuarioActualGlobal = await protegerPagina();
  cargarClientes();

  document.getElementById('inputBuscar').addEventListener('input', (e) => {
    cargarClientes(e.target.value.trim());
  });

  document.getElementById('btnNuevoCliente').addEventListener('click', () => {
    document.getElementById('formCliente').reset();
    document.getElementById('clienteId').value = '';
    document.getElementById('tituloModalCliente').textContent = 'Nuevo cliente';
    document.getElementById('errorCliente').style.display = 'none';
    document.getElementById('modalCliente').classList.add('activo');
  });

  document.getElementById('cerrarModalCliente').addEventListener('click', () => {
    document.getElementById('modalCliente').classList.remove('activo');
  });

  document.getElementById('cerrarModalHistorial').addEventListener('click', () => {
    document.getElementById('modalHistorial').classList.remove('activo');
  });

  document.getElementById('formCliente').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('clienteId').value;
    const cuerpo = {
      nombre: document.getElementById('campoNombre').value.trim(),
      cedula: document.getElementById('campoCedula').value.trim(),
      telefono: document.getElementById('campoTelefono').value.trim(),
      whatsapp: document.getElementById('campoWhatsapp').value.trim(),
      correo: document.getElementById('campoCorreo').value.trim(),
      direccion: document.getElementById('campoDireccion').value.trim(),
    };

    const errorBox = document.getElementById('errorCliente');
    errorBox.style.display = 'none';

    try {
      const respuesta = await fetch(id ? `/api/clientes/${id}` : '/api/clientes', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(cuerpo),
      });
      const datos = await respuesta.json();

      if (!respuesta.ok) {
        errorBox.textContent = datos.error || 'Error al guardar el cliente';
        errorBox.style.display = 'block';
        return;
      }

      document.getElementById('modalCliente').classList.remove('activo');
      cargarClientes(document.getElementById('inputBuscar').value.trim());
    } catch (error) {
      errorBox.textContent = 'No se pudo conectar con el servidor';
      errorBox.style.display = 'block';
    }
  });
});

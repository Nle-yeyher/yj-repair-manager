// ============================================
// YJ Repair Manager - Lógica de Servicios
// ============================================
let usuarioActualGlobal = null;
let serviciosCache = [];

function formatearPesosServicio(v) { return '$' + Number(v).toLocaleString('es-CO'); }

async function cargarServicios() {
  const cuerpo = document.getElementById('cuerpoTablaServicios');
  cuerpo.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:24px; color:var(--texto-suave);">Cargando...</td></tr>';

  try {
    const respuesta = await fetch('/api/servicios', { credentials: 'include' });
    serviciosCache = await respuesta.json();
    pintarServicios();
  } catch (error) {
    cuerpo.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:24px; color:var(--peligro);">Error al cargar</td></tr>';
  }
}

function pintarServicios() {
  const filtro = document.getElementById('filtroCategoria').value;
  const lista = filtro ? serviciosCache.filter(s => s.categoria === filtro) : serviciosCache;
  const cuerpo = document.getElementById('cuerpoTablaServicios');

  if (lista.length === 0) {
    cuerpo.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:24px; color:var(--texto-suave);">No hay servicios registrados</td></tr>';
    return;
  }

  cuerpo.innerHTML = lista.map(s => `
    <tr>
      <td>${s.nombre}</td>
      <td>${s.categoria === 'computador' ? 'Computador' : 'Celular'}</td>
      <td>${formatearPesosServicio(s.precio)}</td>
      <td><span class="badge ${s.estado === 'activo' ? 'badge-listo' : 'badge-cancelado'}">${s.estado}</span></td>
      <td class="no-imprimir">
        ${usuarioActualGlobal && usuarioActualGlobal.rol === 'administrador' ? `
          <button class="btn btn-secundario" style="padding:6px 10px;" onclick="abrirEditarServicio(${s.id})" title="Editar"><i class="fa-solid fa-pen"></i></button>
          <button class="btn btn-peligro" style="padding:6px 10px;" onclick="eliminarServicio(${s.id})" title="Eliminar"><i class="fa-solid fa-trash"></i></button>
        ` : '<span style="color:var(--texto-suave); font-size:12px;">Solo lectura</span>'}
      </td>
    </tr>
  `).join('');
}

function abrirEditarServicio(id) {
  const s = serviciosCache.find(x => x.id === id);
  if (!s) return;
  document.getElementById('tituloModalServicio').textContent = 'Editar servicio';
  document.getElementById('servicioId').value = s.id;
  document.getElementById('campoNombreServicio').value = s.nombre;
  document.getElementById('campoCategoria').value = s.categoria;
  document.getElementById('campoPrecio').value = s.precio;
  document.getElementById('campoEstadoServicio').value = s.estado;
  document.getElementById('errorServicio').style.display = 'none';
  document.getElementById('modalServicio').classList.add('activo');
}

async function eliminarServicio(id) {
  if (!confirm('¿Eliminar este servicio del catálogo?')) return;
  try {
    const respuesta = await fetch(`/api/servicios/${id}`, { method: 'DELETE', credentials: 'include' });
    const datos = await respuesta.json();
    if (!respuesta.ok) { alert(datos.error || 'No se pudo eliminar'); return; }
    cargarServicios();
  } catch (error) {
    alert('Error al eliminar el servicio');
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  usuarioActualGlobal = await protegerPagina();
  cargarServicios();

  if (usuarioActualGlobal && usuarioActualGlobal.rol !== 'administrador') {
    document.getElementById('btnNuevoServicio').style.display = 'none';
  }

  document.getElementById('filtroCategoria').addEventListener('change', pintarServicios);

  document.getElementById('btnNuevoServicio').addEventListener('click', () => {
    document.getElementById('formServicio').reset();
    document.getElementById('servicioId').value = '';
    document.getElementById('tituloModalServicio').textContent = 'Nuevo servicio';
    document.getElementById('errorServicio').style.display = 'none';
    document.getElementById('modalServicio').classList.add('activo');
  });

  document.getElementById('cerrarModalServicio').addEventListener('click', () => {
    document.getElementById('modalServicio').classList.remove('activo');
  });

  document.getElementById('formServicio').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('servicioId').value;
    const cuerpo = {
      nombre: document.getElementById('campoNombreServicio').value.trim(),
      categoria: document.getElementById('campoCategoria').value,
      precio: Number(document.getElementById('campoPrecio').value),
      estado: document.getElementById('campoEstadoServicio').value,
    };
    const errorBox = document.getElementById('errorServicio');
    errorBox.style.display = 'none';

    try {
      const respuesta = await fetch(id ? `/api/servicios/${id}` : '/api/servicios', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(cuerpo),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) {
        errorBox.textContent = datos.error || 'Error al guardar';
        errorBox.style.display = 'block';
        return;
      }
      document.getElementById('modalServicio').classList.remove('activo');
      cargarServicios();
    } catch (error) {
      errorBox.textContent = 'No se pudo conectar con el servidor';
      errorBox.style.display = 'block';
    }
  });
});

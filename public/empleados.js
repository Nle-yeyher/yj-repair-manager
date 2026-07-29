// ============================================
// YJ Repair Manager - Gestión de Empleados (solo administrador)
// ============================================
let usuarioActualEmpleadosId = null;

async function cargarEmpleados() {
  const cuerpo = document.getElementById('cuerpoTablaEmpleados');
  cuerpo.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--texto-suave);">Cargando...</td></tr>';

  try {
    const respuesta = await fetch('/api/usuarios', { credentials: 'include' });
    const empleados = await respuesta.json();

    if (empleados.length === 0) {
      cuerpo.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--texto-suave);">No hay empleados registrados</td></tr>';
      return;
    }

    cuerpo.innerHTML = empleados.map(e => `
      <tr>
        <td>${e.nombre}</td>
        <td>${e.correo}</td>
        <td><span class="badge ${e.rol === 'administrador' ? 'badge-proceso' : 'badge-exito'}">${e.rol === 'administrador' ? 'Administrador' : 'Empleado'}</span></td>
        <td><span class="badge ${e.activo ? 'badge-exito' : 'badge-peligro'}">${e.activo ? 'Activo' : 'Suspendido'}</span></td>
        <td>${new Date(e.fecha_creacion).toLocaleDateString('es-CO')}</td>
        <td>
          ${e.id === usuarioActualEmpleadosId
            ? '<span style="color:var(--texto-suave); font-size:12px;">Tu cuenta</span>'
            : `<button class="btn ${e.activo ? 'btn-peligro' : 'btn-exito'}" style="padding:6px 10px;" onclick="cambiarEstadoEmpleado(${e.id}, ${!e.activo})">
                ${e.activo ? '<i class="fa-solid fa-user-slash"></i> Suspender' : '<i class="fa-solid fa-user-check"></i> Reactivar'}
              </button>`
          }
        </td>
      </tr>
    `).join('');
  } catch (error) {
    cuerpo.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--peligro);">Error al cargar</td></tr>';
  }
}

async function cambiarEstadoEmpleado(id, activo) {
  if (!confirm(activo ? '¿Reactivar a este empleado?' : '¿Suspender a este empleado? No podrá iniciar sesión.')) return;
  await fetch(`/api/usuarios/${id}/estado`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ activo }),
  });
  cargarEmpleados();
}

document.addEventListener('DOMContentLoaded', async () => {
  const usuario = await protegerPagina();
  if (!usuario) return;

  if (usuario.rol !== 'administrador') {
    document.getElementById('avisoSinPermiso').style.display = 'block';
    return;
  }
  usuarioActualEmpleadosId = usuario.id;

  document.getElementById('contenidoEmpleados').style.display = 'block';
  cargarEmpleados();

  document.getElementById('btnNuevoEmpleado').addEventListener('click', () => {
    document.getElementById('formNuevoEmpleado').reset();
    document.getElementById('errorNuevoEmpleado').style.display = 'none';
    document.getElementById('modalNuevoEmpleado').classList.add('activo');
  });
  document.getElementById('cerrarModalEmpleado').addEventListener('click', () => {
    document.getElementById('modalNuevoEmpleado').classList.remove('activo');
  });

  document.getElementById('formNuevoEmpleado').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cuerpo = {
      nombre: document.getElementById('campoNombreEmpleado').value.trim(),
      correo: document.getElementById('campoCorreoEmpleado').value.trim(),
      contrasena: document.getElementById('campoContrasenaEmpleado').value,
      rol: document.getElementById('campoRolEmpleado').value,
    };
    const errorBox = document.getElementById('errorNuevoEmpleado');
    errorBox.style.display = 'none';

    try {
      const respuesta = await fetch('/api/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(cuerpo),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) {
        errorBox.textContent = datos.error || 'Error al crear el empleado';
        errorBox.style.display = 'block';
        return;
      }
      document.getElementById('modalNuevoEmpleado').classList.remove('activo');
      cargarEmpleados();
    } catch (error) {
      errorBox.textContent = 'No se pudo conectar con el servidor';
      errorBox.style.display = 'block';
    }
  });
});

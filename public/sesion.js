// ============================================
// YJ Repair Manager - Verificación de Sesión (compartido)
// Se incluye en TODAS las páginas protegidas (dashboard,
// clientes, reparaciones, etc.) antes que el script propio
// de cada módulo.
// ============================================

// Verifica que haya una sesión activa; si no, redirige al login.
// Devuelve los datos del usuario (id, nombre, rol) si todo está bien.
async function protegerPagina() {
  try {
    const respuesta = await fetch('/api/sesion', { credentials: 'include' });

    if (!respuesta.ok) {
      window.location.href = 'login.html';
      return null;
    }

    const datos = await respuesta.json();
    const usuario = datos.usuario;

    const nombreEl = document.getElementById('nombreUsuarioActual');
    const rolEl = document.getElementById('rolUsuarioActual');
    if (nombreEl) nombreEl.textContent = usuario.nombre;
    if (rolEl) rolEl.textContent = usuario.rol === 'administrador' ? 'Administrador' : 'Empleado';

    // Oculta del sidebar (y de cualquier bloque marcado) las secciones exclusivas
    // del administrador cuando quien inició sesión es un empleado.
    if (usuario.rol !== 'administrador') {
      document.querySelectorAll('.solo-admin').forEach((el) => { el.style.display = 'none'; });
    } else {
      document.querySelectorAll('.solo-empleado').forEach((el) => { el.style.display = 'none'; });
    }

    return usuario;
  } catch (error) {
    window.location.href = 'login.html';
    return null;
  }
}

// Conecta el botón de "Cerrar sesión" del sidebar
function activarBotonCerrarSesion() {
  const btn = document.getElementById('btnCerrarSesion');
  if (!btn) return;

  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      await fetch('/api/logout', { method: 'POST', credentials: 'include' });
    } finally {
      window.location.href = 'login.html';
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  protegerPagina();
  activarBotonCerrarSesion();
});

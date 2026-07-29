// ============================================
// YJ Repair Manager - Script Base Compartido
// (En la Fase 3, módulo Login, completaremos la
//  verificación real de sesión contra el backend)
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  const btnMenuMovil = document.getElementById('btnMenuMovil');
  const sidebar = document.getElementById('sidebar');

  if (btnMenuMovil && sidebar) {
    btnMenuMovil.addEventListener('click', () => {
      sidebar.classList.toggle('abierto');
    });
  }

  const btnCerrarSesion = document.getElementById('btnCerrarSesion');
  if (btnCerrarSesion) {
    btnCerrarSesion.addEventListener('click', (e) => {
      e.preventDefault();
      // La Fase 3 (Login) agregará aquí la petición real
      // para borrar la cookie/token y redirigir a login.html
      console.log('Cerrar sesión (pendiente de conectar con el backend)');
    });
  }
});

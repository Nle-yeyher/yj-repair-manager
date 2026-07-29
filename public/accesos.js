// ============================================
// YJ Repair Manager - Historial de Accesos (solo administrador)
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
  const usuario = await protegerPagina();
  if (!usuario) return;

  if (usuario.rol !== 'administrador') {
    document.getElementById('avisoSinPermiso').style.display = 'block';
    return;
  }

  document.getElementById('contenidoAccesos').style.display = 'block';

  const cuerpo = document.getElementById('cuerpoTablaAccesos');
  try {
    const respuesta = await fetch('/api/accesos', { credentials: 'include' });
    const accesos = await respuesta.json();

    if (accesos.length === 0) {
      cuerpo.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:24px; color:var(--texto-suave);">Aún no hay accesos registrados</td></tr>';
      return;
    }

    cuerpo.innerHTML = accesos.map(a => `
      <tr>
        <td>${a.usuario_nombre}</td>
        <td><span class="badge ${a.usuario_rol === 'administrador' ? 'badge-proceso' : 'badge-exito'}">${a.usuario_rol === 'administrador' ? 'Administrador' : 'Empleado'}</span></td>
        <td>${new Date(a.fecha_acceso).toLocaleString('es-CO')}</td>
        <td style="color:var(--texto-suave);">${a.ip || '-'}</td>
      </tr>
    `).join('');
  } catch (error) {
    cuerpo.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:24px; color:var(--peligro);">Error al cargar</td></tr>';
  }
});

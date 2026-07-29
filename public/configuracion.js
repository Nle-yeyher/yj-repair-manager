// ============================================
// YJ Repair Manager - Lógica de Configuración
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
  const usuario = await protegerPagina();
  if (!usuario) return;

  if (usuario.rol !== 'administrador') {
    document.getElementById('avisoSinPermiso').style.display = 'block';
    return;
  }

  document.getElementById('tarjetaConfig').style.display = 'block';

  try {
    const respuesta = await fetch('/api/configuracion', { credentials: 'include' });
    const config = await respuesta.json();

    document.getElementById('campoNombreNegocio').value = config.nombre_negocio || '';
    document.getElementById('campoNit').value = config.nit || '';
    document.getElementById('campoTelefonoConfig').value = config.telefono || '';
    document.getElementById('campoDireccionConfig').value = config.direccion || '';
    document.getElementById('campoGarantia').value = config.mensaje_garantia || '';
  } catch (error) {
    console.error('Error al cargar configuración:', error);
  }

  document.getElementById('formConfig').addEventListener('submit', async (e) => {
    e.preventDefault();
    const cuerpo = {
      nombre_negocio: document.getElementById('campoNombreNegocio').value.trim(),
      nit: document.getElementById('campoNit').value.trim(),
      telefono: document.getElementById('campoTelefonoConfig').value.trim(),
      direccion: document.getElementById('campoDireccionConfig').value.trim(),
      mensaje_garantia: document.getElementById('campoGarantia').value.trim(),
    };

    const mensaje = document.getElementById('mensajeConfig');
    try {
      const respuesta = await fetch('/api/configuracion', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(cuerpo),
      });
      const datos = await respuesta.json();

      mensaje.style.display = 'block';
      if (!respuesta.ok) {
        mensaje.style.color = 'var(--peligro)';
        mensaje.textContent = datos.error || 'Error al guardar';
      } else {
        mensaje.style.color = 'var(--exito)';
        mensaje.textContent = 'Cambios guardados correctamente';
      }
    } catch (error) {
      mensaje.style.display = 'block';
      mensaje.style.color = 'var(--peligro)';
      mensaje.textContent = 'No se pudo conectar con el servidor';
    }
  });
});

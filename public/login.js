// ============================================
// YJ Repair Manager - Lógica del Login
// ============================================
document.getElementById('formLogin').addEventListener('submit', async (e) => {
  e.preventDefault();

  const correo = document.getElementById('correo').value.trim();
  const contrasena = document.getElementById('contrasena').value;
  const errorBox = document.getElementById('loginError');
  const btnIngresar = document.getElementById('btnIngresar');

  errorBox.style.display = 'none';
  btnIngresar.disabled = true;
  btnIngresar.textContent = 'Ingresando...';

  try {
    const respuesta = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include', // necesario para que la cookie se guarde
      body: JSON.stringify({ correo, contrasena }),
    });

    const datos = await respuesta.json();

    if (!respuesta.ok) {
      errorBox.textContent = datos.error || 'No se pudo iniciar sesión';
      errorBox.style.display = 'block';
      return;
    }

    // Guardamos los datos básicos del usuario para mostrarlos en el header
    sessionStorage.setItem('usuarioActual', JSON.stringify(datos.usuario));

    // El empleado entra directo a su lugar de trabajo (Reparaciones);
    // el administrador entra al Dashboard con la vista general del negocio.
    window.location.href = datos.usuario.rol === 'administrador' ? 'dashboard.html' : 'reparaciones.html';

  } catch (error) {
    errorBox.textContent = 'No se pudo conectar con el servidor. Intenta de nuevo.';
    errorBox.style.display = 'block';
  } finally {
    btnIngresar.disabled = false;
    btnIngresar.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Ingresar';
  }
});

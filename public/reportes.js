// ============================================
// YJ Repair Manager - Lógica de Reportes
// ============================================
document.addEventListener('DOMContentLoaded', async () => {
  const usuario = await protegerPagina();
  if (!usuario) return;

  if (usuario.rol !== 'administrador') {
    document.getElementById('avisoSinPermisoReportes').style.display = 'block';
    return;
  }

  document.getElementById('contenidoReportes').style.display = 'block';

  try {
    const [respIngresos, respEstados] = await Promise.all([
      fetch('/api/reportes/ingresos-mensuales', { credentials: 'include' }),
      fetch('/api/reportes/estados', { credentials: 'include' }),
    ]);
    const ingresos = await respIngresos.json();
    const estados = await respEstados.json();

    new Chart(document.getElementById('graficaIngresos'), {
      type: 'line',
      data: {
        labels: ingresos.map(i => i.mes),
        datasets: [{
          label: 'Ingresos (COP)',
          data: ingresos.map(i => i.total),
          borderColor: '#2563EB',
          backgroundColor: 'rgba(37,99,235,0.15)',
          fill: true,
          tension: 0.3,
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });

    new Chart(document.getElementById('graficaEstados'), {
      type: 'doughnut',
      data: {
        labels: estados.map(e => e.estado),
        datasets: [{
          data: estados.map(e => e.cantidad),
          backgroundColor: ['#93C5FD', '#60A5FA', '#2563EB', '#1E3A8A', '#16A34A', '#059669', '#DC2626'],
        }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
  } catch (error) {
    console.error('Error al cargar reportes:', error);
  }
});
